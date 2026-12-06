CREATE DATABASE IF NOT EXISTS `todo_app`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `todo_app`;

-- 1. Tabel referensi prioritas (menghindari duplikasi label & urutan di tabel tasks)
CREATE TABLE IF NOT EXISTS `priorities` (
  `id` TINYINT UNSIGNED NOT NULL,
  `code` VARCHAR(20) NOT NULL,
  `label` VARCHAR(30) NOT NULL,
  `sort_order` TINYINT UNSIGNED NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_priorities_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Tabel kategori tugas (1 kategori dapat memiliki banyak tugas)
CREATE TABLE IF NOT EXISTS `categories` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(60) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_categories_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Tabel utama tugas dengan relasi Foreign Key ke categories dan priorities
CREATE TABLE IF NOT EXISTS `tasks` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `category_id` INT UNSIGNED NOT NULL,
  `priority_id` TINYINT UNSIGNED NOT NULL DEFAULT 2,
  `title` VARCHAR(160) NOT NULL,
  `notes` TEXT NULL,
  `due_date` DATE NULL,
  `is_completed` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_tasks_category` (`category_id`),
  KEY `idx_tasks_priority` (`priority_id`),
  KEY `idx_tasks_status_due` (`is_completed`, `due_date`),
  CONSTRAINT `fk_tasks_category`
    FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT `fk_tasks_priority`
    FOREIGN KEY (`priority_id`) REFERENCES `priorities` (`id`)
    ON UPDATE CASCADE
    ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Data referensi awal untuk prioritas
INSERT INTO `priorities` (`id`, `code`, `label`, `sort_order`) VALUES
  (1, 'low', 'Rendah', 1),
  (2, 'medium', 'Sedang', 2),
  (3, 'high', 'Tinggi', 3)
ON DUPLICATE KEY UPDATE
  `label` = VALUES(`label`),
  `sort_order` = VALUES(`sort_order`);

-- Data referensi awal untuk kategori
INSERT INTO `categories` (`name`) VALUES
  ('Pekerjaan'),
  ('Pribadi'),
  ('Belajar')
ON DUPLICATE KEY UPDATE
  `name` = VALUES(`name`);
