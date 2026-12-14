package at.alex.llmwatcher

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.core.content.FileProvider
import io.flutter.plugin.common.BinaryMessenger
import io.flutter.plugin.common.EventChannel
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.Closeable
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.IOException
import java.net.URI
import java.net.URISyntaxException
import java.nio.ByteBuffer
import java.nio.CharBuffer
import java.nio.charset.CharacterCodingException
import java.security.GeneralSecurityException
import java.security.KeyStore
import java.security.MessageDigest
import java.security.ProviderException
import java.util.concurrent.Executors
import java.util.concurrent.RejectedExecutionException
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.locks.ReentrantLock
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import javax.net.ssl.HttpsURLConnection
import kotlin.concurrent.withLock

/** Aktualisierung aus dem privaten GitHub-Repository. Zugang und akzeptierte Release-Daten stammen nie aus Adressen, die Dart liefert. */
class AppUpdates(private val context: Context, messenger: BinaryMessenger) : Closeable {
    private val channel = MethodChannel(messenger, "at.alex.llmwatcher/updates")
    private val events = EventChannel(messenger, "at.alex.llmwatcher/updates_progress")
    private val main = Handler(Looper.getMainLooper())
    private val worker = Executors.newSingleThreadExecutor()
    private val watchdog = Executors.newSingleThreadScheduledExecutor()
    private val lock = Any()
    private val pending = mutableSetOf<Reply>()
    private val preferences by lazy {
        context.getSharedPreferences("private_app_updates", Context.MODE_PRIVATE)
    }
    private val keyAlias = "${context.packageName}.updates.token"
    private var closed = false
    private var sequence = 0L
    private var active: Operation? = null
    private var sink: EventChannel.EventSink? = null
    private var candidate: Release? = null
    private var ready: Release? = null
    private var memoryError: String? = null

    private class Failure(val code: String, override val message: String) : Exception(message)
    private class Reply(val result: MethodChannel.Result) {
        var done = false
    }
    private class Operation(val id: Long, val kind: String) {
        val cancelled = AtomicBoolean(false)
        val timedOut = AtomicBoolean(false)
        var connection: HttpsURLConnection? = null
        var timer: ScheduledFuture<*>? = null
    }
    private data class Completion(val value: Any?, val intent: Intent? = null)
    private data class Release(
        val tag: String,
        val version: String,
        val build: Long,
        val notes: String,
        val assetId: Long,
        val assetName: String,
        val size: Long,
        val sha256: String,
    ) {
        fun toMap(): Map<String, Any> = mapOf(
            "tag" to tag, "version" to version, "build" to build, "notes" to notes,
            "url" to "$WEB_RELEASES$tag", "assetId" to assetId, "assetName" to assetName,
            "size" to size, "sha256" to sha256,
        )
    }
    private data class Asset(val id: Long, val name: String, val size: Long)

    init {
        events.setStreamHandler(object : EventChannel.StreamHandler {
            override fun onListen(arguments: Any?, eventSink: EventChannel.EventSink) {
                synchronized(lock) { if (!closed) sink = eventSink }
            }

            override fun onCancel(arguments: Any?) {
                synchronized(lock) { sink = null }
            }
        })
        channel.setMethodCallHandler(::handle)
    }

    private fun handle(call: MethodCall, result: MethodChannel.Result) {
        if (call.method !in METHODS) {
            result.notImplemented()
            return
        }
        val reply = Reply(result)
        val operation: Operation?
        var connection: HttpsURLConnection? = null
        synchronized(lock) {
            if (closed) {
                result.error("update_cancelled", CANCELLED, null)
                return
            }
            pending.add(reply)
            if (call.method == "status") {
                operation = null
            } else {
                val replacing = call.method in setOf("configure", "disconnect", "cancel")
                if (active != null && !replacing) {
                    if (call.method == "check" &&
                        (call.arguments as? Map<*, *>)?.get("automatic") == true
                    ) {
                        finish(reply, SKIPPED, null)
                    } else {
                        finish(reply, null, Failure("update_busy", "Eine Aktualisierung läuft bereits."))
                    }
                    return
                }
                if (replacing) {
                    active?.let {
                        it.cancelled.set(true)
                        it.timer?.cancel(false)
                        connection = it.connection
                    }
                    ready = null
                    if (call.method != "cancel") candidate = null
                }
                operation = Operation(++sequence, call.method)
                active = operation
            }
        }
        connection?.disconnect()
        try {
            worker.execute {
                FILE_LOCK.withLock {
                    execute(call, reply, operation)
                }
            }
        } catch (_: RejectedExecutionException) {
            deliver(reply, operation, null, Failure("update_cancelled", CANCELLED))
        }
    }

    private fun execute(call: MethodCall, reply: Reply, operation: Operation?) {
        var completion: Completion? = null
        var failure: Failure? = null
        try {
            ensureCurrent(operation)
            if (fileOwner !== this) {
                cleanFiles()
                fileOwner = this
            }
            if (operation != null && operation.kind in setOf("check", "download", "install", "data")) {
                operation.timer = watchdog.schedule({
                    val connection = synchronized(lock) {
                        if (active !== operation || operation.cancelled.get() || closed) null
                        else {
                            operation.timedOut.set(true)
                            operation.connection
                        }
                    }
                    connection?.disconnect()
                }, MAX_DURATION_MS, TimeUnit.MILLISECONDS)
            }
            completion = when (call.method) {
                "status" -> Completion(status())
                "configure" -> Completion(configure(call, operation!!))
                "disconnect" -> Completion(disconnect(operation!!))
                "cancel" -> {
                    cleanFiles()
                    Completion(null)
                }
                "check" -> Completion(check(call, operation!!))
                "data" -> Completion(fetchData(operation!!))
                "download" -> Completion(download(call, operation!!))
                "install" -> install(operation!!)
                else -> throw Failure("update_args", "Unbekannter Aktualisierungsauftrag.")
            }
            ensureCurrent(operation)
        } catch (e: Failure) {
            failure = e
        } catch (_: IOException) {
            failure = Failure("update_io", "Die Aktualisierung konnte nicht gelesen oder gespeichert werden. Bitte erneut versuchen.")
        } catch (_: GeneralSecurityException) {
            failure = Failure("update_keystore", "Der sichere Token-Speicher ist nicht verfügbar oder beschädigt. Bitte ausdrücklich trennen und neu verbinden.")
        } catch (_: ProviderException) {
            failure = Failure("update_keystore", "Android kann den sicheren Token-Speicher nicht öffnen. Bitte ausdrücklich trennen und neu verbinden.")
        } catch (_: JSONException) {
            failure = Failure("update_release", "GitHub hat ungültige Veröffentlichungsdaten geliefert.")
        } catch (_: SecurityException) {
            failure = Failure("update_permission", "Android verweigert den Zugriff für die Aktualisierung.")
        } catch (_: PackageManager.NameNotFoundException) {
            failure = Failure("update_package", "Die installierte App-Version konnte nicht geprüft werden.")
        } catch (_: IllegalArgumentException) {
            failure = Failure("update_data", "Die Aktualisierungsdaten oder der sichere Token-Speicher sind ungültig.")
        } catch (_: ClassCastException) {
            failure = Failure("update_storage", "Die gespeicherten Aktualisierungseinstellungen sind beschädigt.")
        } catch (_: RejectedExecutionException) {
            failure = Failure("update_cancelled", CANCELLED)
        } finally {
            operation?.timer?.cancel(false)
            val connection = synchronized(lock) {
                operation?.connection.also { if (operation != null) operation.connection = null }
            }
            connection?.disconnect()
        }
        val cancelled = synchronized(lock) {
            closed || (operation != null && (operation.cancelled.get() || active !== operation))
        }
        if (cancelled) {
            failure = Failure("update_cancelled", CANCELLED)
        } else if (operation?.timedOut?.get() == true) {
            failure = Failure("update_timeout", "Die Aktualisierung hat zu lange gedauert. Bitte erneut versuchen.")
        }
        if (failure != null && operation?.kind in setOf("download", "install")) {
            synchronized(lock) { ready = null }
            try {
                if (fileOwner === this) cleanFiles()
            } catch (_: IOException) {
                if (!cancelled) failure = Failure("update_storage", "Die Aktualisierungsdatei konnte nicht sicher entfernt werden.")
            } catch (_: SecurityException) {
                if (!cancelled) failure = Failure("update_storage", "Android verhindert das Entfernen der Aktualisierungsdatei.")
            } catch (e: Failure) {
                if (!cancelled) failure = e
            }
        }
        if (failure != null && !cancelled) {
            failure = recordFailure(failure, operation?.id)
        }
        deliver(reply, operation, completion, failure)
    }

    private fun deliver(reply: Reply, operation: Operation?, completion: Completion?, failure: Failure?) {
        main.post {
            synchronized(lock) {
                if (reply.done) return@post
                var error = failure
                if (closed || (operation != null && (operation.cancelled.get() || active !== operation))) {
                    error = Failure("update_cancelled", CANCELLED)
                } else if (operation?.timedOut?.get() == true) {
                    error = Failure("update_timeout", "Die Aktualisierung hat zu lange gedauert. Bitte erneut versuchen.")
                }
                val launch = completion?.intent
                if (error == null && launch != null) {
                    try {
                        val host = context as? Activity
                        if (host != null && (host.isFinishing || host.isDestroyed)) {
                            error = Failure("update_cancelled", CANCELLED)
                        } else {
                            if (host == null) launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                            context.startActivity(launch)
                        }
                    } catch (_: ActivityNotFoundException) {
                        error = Failure("update_installer", "Auf diesem Gerät ist kein passender Android-Installer verfügbar.")
                    } catch (_: SecurityException) {
                        error = Failure("update_installer", "Android verhindert das Öffnen des Installers oder der Freigabe.")
                    }
                    if (error != null && error.code != "update_cancelled") {
                        val launchError = error
                        try {
                            worker.execute { FILE_LOCK.withLock { recordFailure(launchError, operation?.id) } }
                        } catch (_: RejectedExecutionException) {
                            // close() hat offene Aufrufe bereits beendet.
                        }
                    }
                }
                if (active === operation && operation != null) active = null
                finish(reply, completion?.value, error)
            }
        }
    }

    private fun finish(reply: Reply, value: Any?, failure: Failure?) {
        if (reply.done) return
        reply.done = true
        pending.remove(reply)
        if (failure == null) reply.result.success(value)
        else reply.result.error(failure.code, failure.message, null)
    }

    private fun ensureCurrent(operation: Operation?) {
        synchronized(lock) {
            if (closed || Thread.currentThread().isInterrupted ||
                (operation != null && (operation.cancelled.get() || active !== operation))
            ) throw Failure("update_cancelled", CANCELLED)
            if (operation?.timedOut?.get() == true) {
                throw Failure("update_timeout", "Die Aktualisierung hat zu lange gedauert. Bitte erneut versuchen.")
            }
        }
    }

    private fun save(editor: SharedPreferences.Editor) {
        if (!editor.commit()) {
            throw Failure("update_storage", "Die Aktualisierungseinstellungen konnten nicht zuverlässig gespeichert werden.")
        }
    }

    private fun clearError(operation: Operation) {
        ensureCurrent(operation)
        save(preferences.edit().remove("lastError"))
        synchronized(lock) { memoryError = null }
    }

    private fun recordFailure(failure: Failure, id: Long?): Failure {
        synchronized(lock) {
            if (closed || (id != null && sequence != id)) return failure
            memoryError = failure.message
        }
        return try {
            save(preferences.edit().putString("lastError", failure.message))
            failure
        } catch (e: Failure) {
            synchronized(lock) { memoryError = e.message }
            e
        } catch (_: SecurityException) {
            val error = Failure("update_storage", "Der Aktualisierungsfehler konnte nicht gespeichert werden.")
            synchronized(lock) { memoryError = error.message }
            error
        }
    }

    private fun status(): Map<String, Any?> {
        val installed = installedPackage()
        val connected = readToken() != null
        return mapOf(
            "supported" to true,
            "connected" to connected,
            "automatic" to preferences.getBoolean("automatic", true),
            "includePrereleases" to preferences.getBoolean("includePrereleases", false),
            "lastCheck" to if (preferences.contains("lastCheck")) preferences.getLong("lastCheck", 0L) else null,
            "lastError" to (synchronized(lock) { memoryError } ?: preferences.getString("lastError", null)),
            "installedVersion" to (installed.versionName ?: ""),
            "installedBuild" to versionCode(installed),
            "canInstall" to canInstall(),
            "ready" to synchronized(lock) { ready != null && fileOwner === this && updateFile().isFile },
        )
    }

    private fun arguments(call: MethodCall): Map<*, *> =
        call.arguments as? Map<*, *> ?: throw Failure("update_args", "Aktualisierungseinstellungen fehlen.")

    private fun boolean(arguments: Map<*, *>, key: String): Boolean =
        arguments[key] as? Boolean ?: throw Failure("update_args", "Eine erforderliche Aktualisierungseinstellung fehlt.")

    private fun configure(call: MethodCall, operation: Operation): Map<String, Any?> {
        val args = arguments(call)
        val automatic = boolean(args, "automatic")
        val prereleases = boolean(args, "includePrereleases")
        val supplied = args["token"]
        if (supplied != null && (supplied !is String || !validToken(supplied))) {
            throw Failure("update_token", "Der Token muss aus 1 bis 512 sichtbaren ASCII-Zeichen ohne Leerzeichen bestehen.")
        }
        if (hasToken()) readToken()
        val editor = preferences.edit()
            .putBoolean("automatic", automatic)
            .putBoolean("includePrereleases", prereleases)
            .remove("lastError")
        if (supplied is String) {
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.ENCRYPT_MODE, tokenKey(create = true))
            val plaintext = supplied.toByteArray(Charsets.UTF_8)
            val encrypted = try { cipher.doFinal(plaintext) } finally { plaintext.fill(0) }
            editor.putString("token_iv", Base64.encodeToString(cipher.iv, Base64.NO_WRAP))
                .putString("token_ciphertext", Base64.encodeToString(encrypted, Base64.NO_WRAP))
        }
        ensureCurrent(operation)
        cleanFiles()
        save(editor)
        synchronized(lock) { memoryError = null }
        return status()
    }

    private fun disconnect(operation: Operation): Map<String, Any?> {
        ensureCurrent(operation)
        cleanFiles()
        save(preferences.edit().remove("token_iv").remove("token_ciphertext").remove("lastCheck").remove("lastError"))
        synchronized(lock) { memoryError = null }
        val store = KeyStore.getInstance("AndroidKeyStore")
        store.load(null)
        if (store.containsAlias(keyAlias)) store.deleteEntry(keyAlias)
        return status()
    }

    private fun validToken(token: String): Boolean =
        token.isNotEmpty() && token.length <= 512 && token.all { it.code in 0x21..0x7e }

    private fun tokenKey(create: Boolean): SecretKey {
        val store = KeyStore.getInstance("AndroidKeyStore")
        store.load(null)
        if (store.containsAlias(keyAlias)) {
            return store.getKey(keyAlias, null) as? SecretKey
                ?: throw Failure("update_keystore", "Der gespeicherte Token-Schlüssel ist beschädigt. Bitte ausdrücklich trennen und neu verbinden.")
        }
        if (!create || hasToken()) {
            throw Failure("update_keystore", "Der Schlüssel zum gespeicherten Token fehlt. Bitte ausdrücklich trennen und neu verbinden.")
        }
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        generator.init(
            KeyGenParameterSpec.Builder(keyAlias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setRandomizedEncryptionRequired(true)
                .build(),
        )
        return generator.generateKey()
    }

    private fun hasToken(): Boolean = preferences.contains("token_iv") || preferences.contains("token_ciphertext")

    private fun readToken(): String? {
        if (!hasToken()) return null
        val iv = preferences.getString("token_iv", null)
            ?: throw Failure("update_keystore", "Der verschlüsselte Token ist beschädigt. Bitte ausdrücklich trennen und neu verbinden.")
        val ciphertext = preferences.getString("token_ciphertext", null)
            ?: throw Failure("update_keystore", "Der verschlüsselte Token ist beschädigt. Bitte ausdrücklich trennen und neu verbinden.")
        if (iv.length != 16 || ciphertext.length !in 24..704) {
            throw Failure("update_keystore", "Der verschlüsselte Token ist ungültig. Bitte ausdrücklich trennen und neu verbinden.")
        }
        val decodedIv: ByteArray
        val decoded: ByteArray
        try {
            decodedIv = Base64.decode(iv, Base64.NO_WRAP)
            decoded = Base64.decode(ciphertext, Base64.NO_WRAP)
        } catch (_: IllegalArgumentException) {
            throw Failure("update_keystore", "Der verschlüsselte Token ist beschädigt. Bitte ausdrücklich trennen und neu verbinden.")
        }
        if (decodedIv.size != 12 || decoded.size !in 17..528) {
            throw Failure("update_keystore", "Der verschlüsselte Token ist ungültig. Bitte ausdrücklich trennen und neu verbinden.")
        }
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, tokenKey(create = false), GCMParameterSpec(128, decodedIv))
        val plaintext = cipher.doFinal(decoded)
        val token = try { String(plaintext, Charsets.UTF_8) } finally { plaintext.fill(0) }
        if (!validToken(token)) {
            throw Failure("update_keystore", "Der gespeicherte Token ist ungültig. Bitte ausdrücklich trennen und neu verbinden.")
        }
        return token
    }

    private fun check(call: MethodCall, operation: Operation): Map<String, Any?> {
        val args = arguments(call)
        val automatic = boolean(args, "automatic")
        // Gemeinsame Regel aller eigenen Apps: jeder App-Start prüft, danach höchstens alle 12 Stunden.
        val minGap = if (args["startup"] == true) 0L else CHECK_INTERVAL_MS
        val now = System.currentTimeMillis()
        if (automatic && (!hasToken() || !preferences.getBoolean("automatic", true) ||
                (preferences.contains("lastCheck") && now - preferences.getLong("lastCheck", 0L) < minGap))
        ) return SKIPPED
        if (!hasToken()) throw Failure("update_not_connected", "Bitte zuerst einen GitHub-Token auf diesem Gerät eingeben.")
        ensureCurrent(operation)
        synchronized(lock) {
            candidate = null
            ready = null
        }
        cleanFiles()
        save(preferences.edit().putLong("lastCheck", now).remove("lastError"))
        synchronized(lock) { memoryError = null }
        val token = readToken()
            ?: throw Failure("update_not_connected", "Bitte zuerst einen GitHub-Token auf diesem Gerät eingeben.")
        val response = fetchBytes(operation, URI(RELEASES_API), token, MAX_JSON_BYTES, binary = false)
        val releases = JSONArray(decodeUtf8(response))
        val installedBuild = versionCode(installedPackage())
        val includePrereleases = preferences.getBoolean("includePrereleases", false)
        var selected: JSONObject? = null
        var selectedTag: MatchResult? = null
        var highest = installedBuild
        var ambiguous = false
        for (index in 0 until releases.length()) {
            ensureCurrent(operation)
            val release = releases.optJSONObject(index) ?: continue
            if (release.opt("draft") != false || release.opt("prerelease") !is Boolean) continue
            if (release.getBoolean("prerelease") && !includePrereleases) continue
            val tag = release.opt("tag_name") as? String ?: continue
            val match = TAG.matchEntire(tag) ?: continue
            val build = match.groupValues[2].toLongOrNull() ?: continue
            if (build <= installedBuild) continue
            if (build > highest) {
                highest = build
                selected = release
                selectedTag = match
                ambiguous = false
            } else if (build == highest) {
                ambiguous = true
            }
        }
        if (ambiguous) throw Failure("update_release", "Mehrere Veröffentlichungen verwenden dieselbe höchste Build-Nummer.")
        val release = selected ?: return mapOf("checked" to true, "release" to null)
        val match = selectedTag!!
        val version = match.groupValues[1]
        val assets = release.getJSONArray("assets")
        val assetPattern = Regex("^LLMwatcher-${Regex.escape(version)}-android-arm64\\.apk$")
        val matching = (0 until assets.length()).mapNotNull { assets.optJSONObject(it) }
            .filter { assetPattern.matches(it.opt("name") as? String ?: "") }
        if (matching.size != 1) {
            throw Failure("update_asset", "Die neueste Veröffentlichung enthält keine eindeutig passende ARM64-APK.")
        }
        val apkJson = matching.single()
        val apk = asset(apkJson, MAX_APK_BYTES)
        val suppliedDigest = apkJson.opt("digest")
        val hash = if (suppliedDigest == null || suppliedDigest == JSONObject.NULL) {
            checksum(operation, assets, apk.name, token)
        } else {
            val digest = suppliedDigest as? String
                ?: throw Failure("update_hash", "Die APK besitzt keine gültige SHA-256-Prüfsumme.")
            DIGEST.matchEntire(digest)?.groupValues?.get(1)?.lowercase()
                ?: throw Failure("update_hash", "Die APK besitzt keine gültige SHA-256-Prüfsumme.")
        }
        val body = release.opt("body")
        val notes = if (body == null || body == JSONObject.NULL) "" else {
            if (body !is String) throw Failure("update_release", "Die Veröffentlichung enthält ungültige Versionshinweise.")
            boundedNotes(body)
        }
        val found = Release(match.value, version, highest, notes, apk.id, apk.name, apk.size, hash)
        synchronized(lock) {
            ensureCurrent(operation)
            candidate = found
        }
        return mapOf("checked" to true, "release" to found.toMap())
    }

    private fun asset(json: JSONObject, limit: Long): Asset {
        val id = integer(json, "id", Long.MAX_VALUE)
        val size = integer(json, "size", limit)
        val name = json.getString("name")
        if (json.opt("state") != "uploaded") {
            throw Failure("update_asset", "Die Aktualisierungsdatei wurde noch nicht vollständig veröffentlicht.")
        }
        val uri = parseUri(json.getString("url"))
        validateUri(uri)
        if (uri.host != API_HOST || uri.rawPath != "$ASSETS_PATH$id" || uri.rawQuery != null) {
            throw Failure("update_asset", "GitHub hat eine ungültige Aktualisierungsadresse geliefert.")
        }
        return Asset(id, name, size)
    }

    private fun integer(json: JSONObject, key: String, maximum: Long): Long {
        val raw = json.opt(key)
        val value = when (raw) {
            is Int -> raw.toLong()
            is Long -> raw
            else -> throw Failure("update_asset", "GitHub hat ungültige Dateiangaben geliefert.")
        }
        if (value !in 1..maximum) throw Failure("update_asset", "Die Aktualisierungsdatei hat ungültige Größen- oder ID-Angaben.")
        return value
    }

    private fun checksum(operation: Operation, assets: JSONArray, name: String, token: String): String {
        val sums = (0 until assets.length()).mapNotNull { assets.optJSONObject(it) }
            .filter { it.opt("name") == "SHA256SUMS.txt" }
        if (sums.size != 1) throw Failure("update_hash", "Für die APK fehlt eine eindeutige SHA-256-Prüfsumme.")
        val sum = asset(sums.single(), MAX_SUMS_BYTES.toLong())
        val bytes = fetchBytes(operation, URI("$API_ORIGIN$ASSETS_PATH${sum.id}"), token, MAX_SUMS_BYTES, binary = true)
        if (bytes.size.toLong() != sum.size) throw Failure("update_hash", "Die Prüfsummendatei ist unvollständig.")
        val matching = decodeUtf8(bytes).lineSequence().mapNotNull { SUM_LINE.matchEntire(it) }
            .filter { it.groupValues[2] == name }.toList()
        if (matching.size != 1) throw Failure("update_hash", "Die Prüfsummendatei enthält keinen eindeutigen Eintrag für diese APK.")
        return matching.single().groupValues[1].lowercase()
    }

    private fun parseUri(value: String): URI = try {
        URI(value)
    } catch (_: URISyntaxException) {
        throw Failure("update_url", "Die Aktualisierungsadresse ist ungültig.")
    }

    private fun validateUri(uri: URI) {
        if (uri.scheme != "https" || uri.rawUserInfo != null || uri.rawFragment != null ||
            uri.port !in setOf(-1, 443) || uri.host !in ALLOWED_HOSTS || uri.rawPath.isNullOrEmpty()
        ) throw Failure("update_url", "Eine unsichere Aktualisierungsadresse wurde abgewiesen.")
    }

    private fun response(operation: Operation, start: URI, token: String, binary: Boolean, accept: String? = null): HttpsURLConnection {
        var uri = start
        var redirects = 0
        while (true) {
            ensureCurrent(operation)
            validateUri(uri)
            if (uri.host == API_HOST && (uri.rawPath != start.rawPath || uri.rawQuery != start.rawQuery)) {
                throw Failure("update_url", "Eine unerwartete GitHub-Weiterleitung wurde abgewiesen.")
            }
            val connection = uri.toURL().openConnection() as HttpsURLConnection
            connection.instanceFollowRedirects = false
            connection.useCaches = false
            connection.connectTimeout = 15_000
            connection.readTimeout = 20_000
            connection.requestMethod = "GET"
            connection.setRequestProperty("Accept", accept ?: if (binary) "application/octet-stream" else "application/vnd.github+json")
            connection.setRequestProperty("Accept-Encoding", "identity")
            connection.setRequestProperty("Cache-Control", "no-store")
            connection.setRequestProperty("User-Agent", "LLMwatcher-Android-Updater")
            if (uri.host == API_HOST) {
                connection.setRequestProperty("Authorization", "Bearer $token")
                connection.setRequestProperty("X-GitHub-Api-Version", "2022-11-28")
            }
            synchronized(lock) {
                ensureCurrent(operation)
                operation.connection = connection
            }
            val code = connection.responseCode
            ensureCurrent(operation)
            if (code in REDIRECT_CODES) {
                val location = connection.getHeaderField("Location")
                connection.disconnect()
                synchronized(lock) { if (operation.connection === connection) operation.connection = null }
                if (!binary || redirects++ >= 5 || location == null || location.length > 16_384) {
                    throw Failure("update_redirect", "Die Aktualisierung wurde über eine unzulässige Weiterleitung abgewiesen.")
                }
                uri = uri.resolve(parseUri(location))
                continue
            }
            if (code != HttpsURLConnection.HTTP_OK) {
                val message = when (code) {
                    401, 403 -> "GitHub verweigert den Zugriff. Bitte Token-Berechtigungen oder das Zugriffslimit prüfen."
                    404 -> "Das private Repository oder die Aktualisierungsdatei ist für diesen Token nicht verfügbar."
                    429 -> "Das GitHub-Zugriffslimit wurde erreicht. Bitte später erneut versuchen."
                    else -> "Die Aktualisierung konnte nicht von GitHub abgerufen werden."
                }
                throw Failure("update_http", message)
            }
            val encoding = connection.contentEncoding
            if (encoding != null && !encoding.equals("identity", ignoreCase = true)) {
                throw Failure("update_data", "Eine unerwartet komprimierte Aktualisierungsantwort wurde abgewiesen.")
            }
            return connection
        }
    }

    private fun fetchBytes(operation: Operation, uri: URI, token: String, limit: Int, binary: Boolean, accept: String? = null): ByteArray {
        val connection = response(operation, uri, token, binary, accept)
        try {
            if (connection.contentLengthLong > limit) throw Failure("update_size", "Die Aktualisierungsantwort ist zu groß.")
            return connection.inputStream.use { input ->
                val output = ByteArrayOutputStream()
                val buffer = ByteArray(16 * 1024)
                while (true) {
                    ensureCurrent(operation)
                    val count = input.read(buffer)
                    ensureCurrent(operation)
                    if (count == -1) break
                    if (output.size() + count > limit) throw Failure("update_size", "Die Aktualisierungsantwort ist zu groß.")
                    output.write(buffer, 0, count)
                }
                output.toByteArray()
            }
        } finally {
            connection.disconnect()
            synchronized(lock) { if (operation.connection === connection) operation.connection = null }
        }
    }

    private fun decodeUtf8(bytes: ByteArray): String = try {
        Charsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(bytes)).toString()
    } catch (_: CharacterCodingException) {
        throw Failure("update_data", "Die Aktualisierungsantwort enthält ungültigen Text.")
    }

    private fun boundedNotes(text: String): String {
        val bytes = text.toByteArray(Charsets.UTF_8)
        if (bytes.size <= MAX_NOTES_BYTES) return text
        val characters = CharBuffer.allocate(MAX_NOTES_BYTES)
        Charsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(bytes, 0, MAX_NOTES_BYTES), characters, false)
        characters.flip()
        return characters.toString()
    }

    // Tagesaktuelle Daten (watcher.json) aus dem privaten Daten-Zweig; nutzt denselben gespeicherten Zugang wie die App-Updates.
    private fun fetchData(operation: Operation): String {
        val token = readToken()
            ?: throw Failure("update_not_connected", "Bitte zuerst einen GitHub-Token auf diesem Gerät eingeben.")
        val bytes = fetchBytes(operation, URI(DATA_URL), token, MAX_DATA_BYTES, binary = false, accept = "application/vnd.github.raw+json")
        return decodeUtf8(bytes)
    }

    private fun download(call: MethodCall, operation: Operation): Map<String, Boolean> {
        val tag = arguments(call)["tag"] as? String
            ?: throw Failure("update_args", "Die ausgewählte Veröffentlichung fehlt.")
        val release = synchronized(lock) {
            candidate?.takeIf { it.tag == tag }
        } ?: throw Failure("update_candidate", "Bitte zuerst erneut nach einer Aktualisierung suchen.")
        val token = readToken()
            ?: throw Failure("update_not_connected", "Bitte zuerst einen GitHub-Token auf diesem Gerät eingeben.")
        synchronized(lock) { ready = null }
        cleanFiles()
        val directory = updateDirectory()
        if (!directory.isDirectory && !directory.mkdirs()) {
            throw Failure("update_storage", "Der Aktualisierungsordner konnte nicht erstellt werden.")
        }
        val part = partFile()
        val digest = MessageDigest.getInstance("SHA-256")
        val connection = response(operation, URI("$API_ORIGIN$ASSETS_PATH${release.assetId}"), token, binary = true)
        var received = 0L
        var lastEvent = 0L
        try {
            val length = connection.contentLengthLong
            if (length >= 0 && length != release.size) throw Failure("update_size", "Die gemeldete APK-Größe stimmt nicht überein.")
            progress(operation, "downloading", 0, release.size)
            connection.inputStream.use { input ->
                FileOutputStream(part).use { output ->
                    val buffer = ByteArray(64 * 1024)
                    while (true) {
                        ensureCurrent(operation)
                        val count = input.read(buffer)
                        ensureCurrent(operation)
                        if (count == -1) break
                        received += count
                        if (received > release.size || received > MAX_APK_BYTES) {
                            throw Failure("update_size", "Die heruntergeladene APK überschreitet die erwartete Größe.")
                        }
                        output.write(buffer, 0, count)
                        digest.update(buffer, 0, count)
                        val now = SystemClock.elapsedRealtime()
                        if (now - lastEvent >= 200 || received == release.size) {
                            progress(operation, "downloading", received, release.size)
                            lastEvent = now
                        }
                    }
                    output.fd.sync()
                }
            }
        } finally {
            connection.disconnect()
            synchronized(lock) { if (operation.connection === connection) operation.connection = null }
        }
        if (received != release.size) throw Failure("update_size", "Die APK wurde nicht vollständig heruntergeladen.")
        progress(operation, "verifying", received, release.size)
        verifyDigest(digest.digest(), release)
        verifyPackage(part, release)
        clearError(operation)
        synchronized(lock) {
            ensureCurrent(operation)
            if (!part.renameTo(updateFile())) throw Failure("update_storage", "Die geprüfte APK konnte nicht bereitgestellt werden.")
            ready = release
        }
        progress(operation, "ready", received, release.size)
        return mapOf("ready" to true)
    }

    private fun progress(operation: Operation, phase: String, received: Long, total: Long) {
        main.post {
            synchronized(lock) {
                if (!closed && active === operation && !operation.cancelled.get() && !operation.timedOut.get()) {
                    sink?.success(mapOf("phase" to phase, "received" to received, "total" to total))
                }
            }
        }
    }

    private fun verifyDigest(actual: ByteArray, release: Release) {
        val expected = ByteArray(32) { index -> release.sha256.substring(index * 2, index * 2 + 2).toInt(16).toByte() }
        if (!MessageDigest.isEqual(actual, expected)) {
            throw Failure("update_hash", "Die SHA-256-Prüfsumme der APK stimmt nicht überein. Die Datei wurde verworfen.")
        }
    }

    @Suppress("DEPRECATION")
    private fun installedPackage(): PackageInfo = context.packageManager.getPackageInfo(context.packageName, signatureFlags())

    private fun signatureFlags(): Int = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        PackageManager.GET_SIGNING_CERTIFICATES
    } else {
        @Suppress("DEPRECATION")
        PackageManager.GET_SIGNATURES
    }

    @Suppress("DEPRECATION")
    private fun versionCode(info: PackageInfo): Long =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) info.longVersionCode else info.versionCode.toLong()

    @Suppress("DEPRECATION")
    private fun signers(info: PackageInfo): Set<String> {
        val signatures = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            info.signingInfo?.apkContentsSigners
        } else info.signatures
        if (signatures.isNullOrEmpty()) throw Failure("update_signature", "Die APK-Signatur konnte nicht sicher geprüft werden.")
        return signatures.map {
            val bytes = it.toByteArray()
            if (bytes.isEmpty()) throw Failure("update_signature", "Eine APK-Signatur ist ungültig.")
            Base64.encodeToString(bytes, Base64.NO_WRAP)
        }.toSet()
    }

    @Suppress("DEPRECATION")
    private fun verifyPackage(file: File, release: Release) {
        if (!file.isFile || file.length() != release.size) {
            throw Failure("update_size", "Die Aktualisierungsdatei fehlt oder ihre Größe wurde verändert.")
        }
        val installed = installedPackage()
        val archive = context.packageManager.getPackageArchiveInfo(file.absolutePath, signatureFlags())
            ?: throw Failure("update_package", "Die heruntergeladene Datei ist keine prüfbare Android-APK.")
        if (installed.packageName != PACKAGE_NAME || archive.packageName != PACKAGE_NAME ||
            versionCode(archive) != release.build || release.build <= versionCode(installed) ||
            archive.versionName != release.version
        ) throw Failure("update_package", "Paketname oder Version der APK passen nicht zu dieser Aktualisierung.")
        if (signers(archive) != signers(installed)) {
            throw Failure("update_signature", "Die APK wurde nicht mit genau denselben Schlüsseln wie die installierte App signiert.")
        }
    }

    private fun canInstall(): Boolean =
        Build.VERSION.SDK_INT < Build.VERSION_CODES.O || context.packageManager.canRequestPackageInstalls()

    private fun install(operation: Operation): Completion {
        val release = synchronized(lock) {
            ready?.takeIf { fileOwner === this }
        } ?: throw Failure("update_not_ready", "Bitte zuerst eine Aktualisierung vollständig herunterladen und prüfen.")
        val file = updateFile()
        if (!file.isFile || file.length() != release.size) {
            throw Failure("update_size", "Die geprüfte APK fehlt oder wurde verändert.")
        }
        val digest = MessageDigest.getInstance("SHA-256")
        var received = 0L
        FileInputStream(file).use { input ->
            val buffer = ByteArray(64 * 1024)
            while (true) {
                ensureCurrent(operation)
                val count = input.read(buffer)
                if (count == -1) break
                received += count
                if (received > release.size) throw Failure("update_size", "Die APK wurde nach der Prüfung verändert.")
                digest.update(buffer, 0, count)
            }
        }
        if (received != release.size) throw Failure("update_size", "Die APK wurde nach der Prüfung verändert.")
        verifyDigest(digest.digest(), release)
        verifyPackage(file, release)
        clearError(operation)
        ensureCurrent(operation)
        if (!canInstall()) {
            return Completion(
                "permissionRequired",
                Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${context.packageName}")),
            )
        }
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.updates", file)
        val intent = Intent(Intent.ACTION_VIEW)
            .setDataAndType(uri, "application/vnd.android.package-archive")
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        intent.clipData = ClipData.newRawUri("APK", uri)
        return Completion("started", intent)
    }

    private fun updateDirectory(): File {
        val cache = context.cacheDir.canonicalFile
        val directory = File(cache, "app_updates")
        if (directory.canonicalFile != directory) {
            throw Failure("update_storage", "Ein unsicherer Aktualisierungsordner wurde abgewiesen.")
        }
        return directory
    }

    private fun ownFile(name: String): File {
        val directory = updateDirectory()
        val file = File(directory, name)
        if (file.canonicalFile != file) throw Failure("update_storage", "Eine unsichere Aktualisierungsdatei wurde abgewiesen.")
        return file
    }

    private fun partFile(): File = ownFile("update.apk.part")
    private fun updateFile(): File = ownFile("update.apk")

    private fun cleanFiles() {
        for (file in listOf(partFile(), updateFile())) {
            if (file.exists() && (!file.isFile || !file.delete())) {
                throw Failure("update_storage", "Eine alte Aktualisierungsdatei konnte nicht sicher entfernt werden.")
            }
        }
    }

    override fun close() {
        val connection: HttpsURLConnection?
        synchronized(lock) {
            if (closed) return
            closed = true
            sequence++
            active?.cancelled?.set(true)
            active?.timer?.cancel(false)
            connection = active?.connection
            active = null
            ready = null
            candidate = null
            sink = null
            for (reply in pending.toList()) finish(reply, null, Failure("update_cancelled", CANCELLED))
        }
        connection?.disconnect()
        channel.setMethodCallHandler(null)
        events.setStreamHandler(null)
        watchdog.shutdownNow()
        try {
            worker.execute {
                FILE_LOCK.withLock {
                    if (fileOwner === this) {
                        try {
                            cleanFiles()
                        } catch (_: IOException) {
                            // Eine neue Instanz entfernt alte Updatedateien, bevor sie sie nutzt.
                        } catch (_: SecurityException) {
                            // Es dürfen keine anderen Cache-Dateien oder -Ordner entfernt werden.
                        } catch (_: Failure) {
                            // Beim Aufräumen nie einem unerwarteten Cache-Pfad folgen.
                        } finally {
                            fileOwner = null
                        }
                    }
                }
            }
        } catch (_: RejectedExecutionException) {
            // close() ist wiederholbar; ein beendeter Executor nimmt keine neue Arbeit an.
        }
        worker.shutdown()
    }

    private companion object {
        const val PACKAGE_NAME = "at.alex.llmwatcher"
        const val API_HOST = "api.github.com"
        const val API_ORIGIN = "https://api.github.com"
        const val ASSETS_PATH = "/repos/MSalexGH/LLMwatcher/releases/assets/"
        const val RELEASES_API = "$API_ORIGIN/repos/MSalexGH/LLMwatcher/releases?per_page=100"
        const val WEB_RELEASES = "https://github.com/MSalexGH/LLMwatcher/releases/tag/"
        const val MAX_APK_BYTES = 100L * 1024 * 1024
        const val MAX_JSON_BYTES = 2 * 1024 * 1024
        const val MAX_DATA_BYTES = 8 * 1024 * 1024
        const val DATA_URL = "$API_ORIGIN/repos/MSalexGH/LLMwatcher/contents/watcher.json?ref=daten"
        const val MAX_SUMS_BYTES = 64 * 1024
        const val MAX_NOTES_BYTES = 32 * 1024
        const val MAX_DURATION_MS = 10L * 60 * 1000
        const val CHECK_INTERVAL_MS = 12L * 60 * 60 * 1000
        const val CANCELLED = "Die Aktualisierung wurde abgebrochen."
        val TAG = Regex("^v(\\d+\\.\\d+\\.\\d+)-build(\\d+)$")
        val DIGEST = Regex("^sha256:([0-9a-fA-F]{64})$")
        val SUM_LINE = Regex("^([0-9a-fA-F]{64})[ \\t]+\\*?([^\\r\\n]+)$")
        val METHODS = setOf("status", "configure", "disconnect", "check", "download", "cancel", "install", "data")
        val ALLOWED_HOSTS = setOf(API_HOST, "release-assets.githubusercontent.com", "objects.githubusercontent.com")
        val REDIRECT_CODES = setOf(301, 302, 303, 307, 308)
        val SKIPPED: Map<String, Any?> = mapOf("checked" to false, "release" to null)

        // Das Aufräumen einer beendeten Instanz darf die geprüfte APK ihres Nachfolgers nicht löschen.
        val FILE_LOCK = ReentrantLock()
        var fileOwner: AppUpdates? = null
    }
}
