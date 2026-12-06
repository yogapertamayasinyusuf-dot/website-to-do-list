<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/config/database.php';

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$pdo = getDatabaseConnection();

function readJsonInput(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return [];
    }
    $decoded = json_decode($raw, true);
    if (!is_array($decoded)) {
        sendJsonResponse(400, [
            'success' => false,
            'message' => 'Format JSON tidak valid.',
        ]);
    }
    return $decoded;
}

try {
    if ($method === 'GET') {
        $stmt = $pdo->query(
            'SELECT c.id, c.name, COUNT(t.id) AS task_count
             FROM categories c
             LEFT JOIN tasks t ON t.category_id = c.id
             GROUP BY c.id, c.name
             ORDER BY c.name ASC'
        );
        $categories = $stmt->fetchAll();

        sendJsonResponse(200, [
            'success' => true,
            'data' => $categories,
        ]);
    }

    if ($method === 'POST') {
        $input = readJsonInput();
        $name = trim((string) ($input['name'] ?? ''));

        if ($name === '') {
            sendJsonResponse(422, [
                'success' => false,
                'message' => 'Nama kategori wajib diisi.',
            ]);
        }

        if (mb_strlen($name) > 60) {
            sendJsonResponse(422, [
                'success' => false,
                'message' => 'Nama kategori maksimal 60 karakter.',
            ]);
        }

        $checkStmt = $pdo->prepare('SELECT id FROM categories WHERE LOWER(name) = LOWER(:name) LIMIT 1');
        $checkStmt->execute([':name' => $name]);
        if ($checkStmt->fetch()) {
            sendJsonResponse(409, [
                'success' => false,
                'message' => 'Kategori dengan nama tersebut sudah ada.',
            ]);
        }

        $insertStmt = $pdo->prepare('INSERT INTO categories (name) VALUES (:name)');
        $insertStmt->execute([':name' => $name]);

        $newId = (int) $pdo->lastInsertId();
        sendJsonResponse(201, [
            'success' => true,
            'message' => 'Kategori berhasil ditambahkan.',
            'data' => [
                'id' => $newId,
                'name' => $name,
                'task_count' => 0,
            ],
        ]);
    }

    if ($method === 'DELETE') {
        $input = readJsonInput();
        $id = (int) ($_GET['id'] ?? $input['id'] ?? 0);

        if ($id <= 0) {
            sendJsonResponse(422, [
                'success' => false,
                'message' => 'ID kategori tidak valid.',
            ]);
        }

        $stmt = $pdo->prepare('DELETE FROM categories WHERE id = :id');
        $stmt->execute([':id' => $id]);

        if ($stmt->rowCount() === 0) {
            sendJsonResponse(404, [
                'success' => false,
                'message' => 'Kategori tidak ditemukan.',
            ]);
        }

        sendJsonResponse(200, [
            'success' => true,
            'message' => 'Kategori berhasil dihapus.',
        ]);
    }

    sendJsonResponse(405, [
        'success' => false,
        'message' => 'Metode HTTP tidak diizinkan.',
    ]);
} catch (PDOException $e) {
    error_log('[TodoApp Categories API] ' . $e->getMessage());

    if ($e->getCode() === '23000') {
        sendJsonResponse(409, [
            'success' => false,
            'message' => 'Kategori tidak dapat dihapus karena masih digunakan oleh tugas yang ada.',
        ]);
    }

    sendJsonResponse(500, [
        'success' => false,
        'message' => 'Terjadi kesalahan pada server saat memproses kategori.',
    ]);
}
