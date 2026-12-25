# Security Specification — SIM Kurikulum SDIQU Al Bahjah Cirebon

## 1. Data Invariants
1. **Unapproved / Anonymous Privacy Gate**: Pengguna tanpa login atau berstatus `pending` tidak boleh membaca (`get` maupun `list`) koleksi `santri`, `guru`, `kelas`, `mataPelajaran`, `tahunAjaran`, `semester`, `monitoringNotes`, atau `users` milik orang lain.
2. **Prevent Self-Assigned Roles**: Pengguna baru yang mendaftarkan dokumen `users/{uid}` wajib menetapkan `role: "pending"` dan `status: "pending"`, kecuali email Google terverifikasi cocok dengan admin bootstrap (`zidanbriliandika@students.staialbahjah.ac.id`).
3. **Immutable Ownership & Temporal Integrity**: Semua field `createdAt` harus sama dengan `request.time` saat `create` dan tidak boleh diubah saat `update`. Field `updatedAt` selalu sama dengan `request.time`.
4. **Role Partitioning**:
   - **Admin**: Akses penuh terhadap seluruh data master, manajemen pengguna, pengumuman, statistik publik, dan catatan monitoring.
   - **Kepala Sekolah/Waka Kurikulum**: Membaca seluruh data master, daftar pengguna, pengumuman, dan membuat/mengubah catatan monitoring milik sendiri serta pengumuman.
   - **Guru**: Membaca data master untuk keperluan akademik (termasuk santri), mengubah profil pengguna sendiri (tanpa `role`/`status`/`guruId`/`catatanAdmin`), dan mengubah data `guru` miliknya sendiri jika `userUid == request.auth.uid`.
5. **PII Isolation**: Statistik publik pada beranda hanya membaca `/publicStats/summary` (berisi angka agregat tanpa nama/kontak santri).
6. **Strict Schema Enforcement**: Seluruh operasi `create` dan `update` wajib melewati fungsi validator `isValid[Entity]()` dengan `hasAll`, `hasOnly`, validasi tipe, batas ukuran string, dan `affectedKeys().hasOnly(...)` pada setiap cabang `update`.

## 2. "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Self-Role Escalation (Create)**: User baru mengirim `{ "uid": "u1", "role": "admin", "status": "active" }` ke `/users/u1`.
2. **Self-Role Escalation (Update)**: Guru mengirim `{ "role": "admin" }` ke `/users/u1`.
3. **Unapproved Santri Read**: User dengan `role: "pending"` melakukan `get`/`list` ke `/santri`.
4. **Anonymous Santri Read**: Pengunjung tanpa login melakukan `list` ke `/santri`.
5. **Email Spoofing**: Token dengan `email: "zidanbriliandika@students.staialbahjah.ac.id"` namun `email_verified: false`.
6. **Shadow Field Injection**: Admin atau user mengirim field tambahan `{ "isSuper": true }` pada dokumen `/santri/s1`.
7. **ID Poisoning**: Penulisan dokumen `/kelas/<200-char-invalid-id!@#>`.
8. **Guru Modifying Other Teacher**: Guru A (`uidA`) mengedit dokumen `/guru/gB` milik Guru B (`userUid: "uidB"`).
9. **Guru Creating/Deleting Santri**: Guru mengirim `create` atau `delete` pada `/santri/s1`.
10. **Kepala Sekolah Deleting Master Data**: Kepala Sekolah mengirim `delete` pada `/kelas/k1`.
11. **Timestamp Forgery**: Payload `create` menyisipkan `createdAt` masa lalu alih-alih `request.time`.
12. **Oversized String / Resource Poisoning**: Payload `/announcements/a1` dengan `judul` sepanjang 500 karakter atau `isi` 10.000 karakter.
