# Catatan Tugas (To-Do List PHP & MySQL)

Aplikasi web To-Do List sederhana untuk dijalankan di `localhost` menggunakan XAMPP (Apache + MySQL + PHP) dengan frontend HTML, CSS, dan JavaScript murni.

## Struktur Proyek

- `index.html` : Antarmuka utama aplikasi
- `assets/css/style.css` : Gaya visual dan responsivitas
- `assets/js/app.js` : Logika CRUD, pencarian, filter, modal, dan status UI
- `config/env.php` : Pembaca file `.env` tanpa dependensi eksternal
- `config/database.php` : Koneksi PDO MySQL terpisah dengan penanganan galat aman
- `api/tasks.php` : Endpoint Create, Read, Update, Delete untuk tabel `tasks`
- `api/categories.php` : Endpoint untuk membaca, menambah, dan menghapus kategori
- `database/schema.sql` : Skema database relasional MySQL ternormalisasi (3NF)
- `.env` & `.env.example` : Variabel koneksi database

## Cara Menjalankan di XAMPP

1. Ekstrak folder `todo-app` ke dalam direktori `htdocs` XAMPP (misalnya `C:\xampp\htdocs\todo-app` di Windows atau `/Applications/XAMPP/htdocs/todo-app` di macOS).
2. Buka **XAMPP Control Panel**, lalu jalankan **Apache** dan **MySQL**.
3. Buka **phpMyAdmin** di `http://localhost/phpmyadmin`.
4. Pilih menu **Import**, lalu pilih file `database/schema.sql` dan klik **Go** (atau **Import**). Database `todo_app` beserta tabel `priorities`, `categories`, dan `tasks` akan dibuat otomatis.
5. Jika username/password MySQL Anda berbeda dari bawaan XAMPP (`root` tanpa password), sesuaikan isi file `.env`.
6. Buka browser dan akses `http://localhost/todo-app/`.
