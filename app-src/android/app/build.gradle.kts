plugins {
    id("com.android.application")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

android {
    namespace = "at.alex.llmwatcher"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    // Nur Deutsch und Englisch: kleinere resources.arsc, keine fremden Sprachpakete.
    androidResources {
        localeFilters += listOf("de", "en")
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    defaultConfig {
        applicationId = "at.alex.llmwatcher"
        // Adaptive launcher icon and Android 8+ install flow; the private device is newer.
        minSdk = 26
        targetSdk = flutter.targetSdkVersion
        versionCode = flutter.versionCode
        versionName = flutter.versionName
        if (project.findProperty("llmwatcher.arm64Only")?.toString() == "true") {
            ndk {
                abiFilters.clear()
                abiFilters.add("arm64-v8a")
            }
        }
    }

    signingConfigs {
        getByName("debug") {
            storeFile = file(System.getenv("LLMWATCHER_DEBUG_KEYSTORE")
                ?: "${System.getProperty("user.home")}/.android/debug.keystore")
        }
    }

    // Native Bibliotheken (libflutter.so, libapp.so) liegen unkomprimiert direkt in der APK und
    // werden von Android ohne Entpacken geladen: kleinster Installationsplatz auf dem Geraet,
    // dafuer eine groessere APK-Datei (ca. 21 MB). Entscheidung Alexander 20.10.2026.
    // Mit -Pllmwatcher.compressedNativeLibs=true koennte man stattdessen eine kleinere APK
    // (ca. 10 MB) bauen, die bei der Installation entpackt wird (ca. +9 MB auf dem Geraet).
    packaging {
        jniLibs {
            useLegacyPackaging = project.findProperty("llmwatcher.compressedNativeLibs")?.toString() == "true"
        }
        // Reine Build-/Debug-Metadaten ohne Laufzeitnutzung in der APK.
        resources {
            excludes += setOf(
                "**/*.kotlin_builtins",
                "**/DebugProbesKt.bin",
                "**/kotlin-tooling-metadata.json",
            )
        }
    }

    buildTypes {
        release {
            // Private test build, signed with the existing private test key shared by the own apps.
            signingConfig = signingConfigs.getByName("debug")
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}

flutter {
    source = "../.."
}
