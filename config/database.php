<?php
declare(strict_types=1);

require_once __DIR__ . '/env.php';

/**
 * Mengembalikan koneksi PDO ke MySQL dengan penanganan galat aman.
 */
function getDatabaseConnection(): PDO
{
    static $pdo = null;

    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $envPath = dirname(__DIR__) . DIRECTORY_SEPARATOR . '.env';
    $env = loadEnvFile($envPath);

    $host = $env['DB_HOST'] ?? '127.0.0.1';
    $port = $env['DB_PORT'] ?? '3306';
    $dbName = $env['DB_NAME'] ?? 'todo_app';
    $user = $env['DB_USER'] ?? 'root';
    $pass = $env['DB_PASS'] ?? '';
    $debug = (($env['APP_DEBUG'] ?? 'false') === 'true');

    $dsn = sprintf(
        'mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4',
        $host,
        $port,
        $dbName
    );

    $options = [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ];

    try {
        $pdo = new PDO($dsn, $user, $pass, $options);
        return $pdo;
    } catch (PDOException $e) {
        error_log('[TodoApp DB Error] ' . $e->getMessage());

        http_response_code(500);
        header('Content-Type: application/json; charset=utf-8');

        $message = $debug
            ? 'Koneksi database gagal: ' . $e->getMessage()
            : 'Gagal terhubung ke database. Pastikan MySQL di XAMPP sudah aktif dan database todo_app tersedia.';

        echo json_encode([
            'success' => false,
            'message' => $message,
        ], JSON_UNESCAPED_UNICODE);
        exit;
    }
}

/**
 * Mengirim respons JSON terstandar dan menghentikan eksekusi.
 */
function sendJsonResponse(int $statusCode, array $payload): void
{
    http_response_code($statusCode);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}
