/** Geräte-Voreinstellungen für die Lokal-Schätzung (Herstellerangaben, ohne Gewähr). */
export const HARDWARE = [
  { id: 'phone-12', name: 'Smartphone 12 GB', kind: 'phone', memGb: 12, usableGb: 6, bwGbs: 60, powerW: 8 },
  { id: 'laptop-16', name: 'Laptop 16 GB RAM (ohne GPU)', kind: 'cpu', memGb: 16, usableGb: 10, bwGbs: 75, powerW: 45 },
  { id: 'gpu-8', name: 'GPU 8 GB (z. B. RTX 4060)', kind: 'gpu', memGb: 8, usableGb: 7.2, bwGbs: 272, powerW: 190 },
  { id: 'gpu-12', name: 'GPU 12 GB (z. B. RTX 4070)', kind: 'gpu', memGb: 12, usableGb: 10.8, bwGbs: 504, powerW: 260 },
  { id: 'gpu-16', name: 'GPU 16 GB (z. B. RTX 5070 Ti)', kind: 'gpu', memGb: 16, usableGb: 14.4, bwGbs: 896, powerW: 330 },
  { id: 'gpu-24', name: 'GPU 24 GB (z. B. RTX 4090)', kind: 'gpu', memGb: 24, usableGb: 21.6, bwGbs: 1008, powerW: 420 },
  { id: 'gpu-32', name: 'GPU 32 GB (z. B. RTX 5090)', kind: 'gpu', memGb: 32, usableGb: 29, bwGbs: 1792, powerW: 560 },
  { id: 'gpu-48', name: '2 GPUs, zusammen 48 GB (z. B. 2 × RTX 3090)', kind: 'gpu', memGb: 48, usableGb: 42, bwGbs: 936, powerW: 600 },
  { id: 'gpu-96', name: 'Workstation-GPU 96 GB (z. B. RTX PRO 6000)', kind: 'gpu', memGb: 96, usableGb: 88, bwGbs: 1792, powerW: 650 },
  { id: 'mac-16', name: 'MacBook Air 16 GB (M-Serie)', kind: 'unified', memGb: 16, usableGb: 11, bwGbs: 120, powerW: 25 },
  { id: 'mac-48', name: 'Mac mini M4 Pro 48 GB', kind: 'unified', memGb: 48, usableGb: 36, bwGbs: 273, powerW: 65 },
  { id: 'mac-128', name: 'MacBook Pro M4 Max 128 GB', kind: 'unified', memGb: 128, usableGb: 96, bwGbs: 546, powerW: 90 },
  { id: 'mac-512', name: 'Mac Studio M3 Ultra 512 GB', kind: 'unified', memGb: 512, usableGb: 384, bwGbs: 819, powerW: 180 },
  { id: 'strix-128', name: 'AMD Ryzen AI Max+ 395, 128 GB', kind: 'unified', memGb: 128, usableGb: 96, bwGbs: 256, powerW: 120 },
  { id: 'spark-128', name: 'NVIDIA DGX Spark, 128 GB', kind: 'unified', memGb: 128, usableGb: 110, bwGbs: 273, powerW: 170 },
];

// Gigabyte je Milliarde Parameter bei gängigen Quantisierungen (GGUF Q4_K_M ~4,85 / Q8_0 ~8,5 Bit je Gewicht).
export const GB_PER_B = { q4: 0.606, q8: 1.0625, bf16: 2.0 };
export const OVERHEAD_GB = 1.2;
export const BW_EFFICIENCY = 0.65;
