<?php
declare(strict_types=1);

require_once dirname(__DIR__) . '/config/database.php';

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$pdo = getDatabaseConnection();

function readTaskJsonInput(): array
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

function validateDateOrNull(?string $date): ?string
{
    if ($date === null) {
        return null;
    }
    $trimmed = trim($date);
    if ($trimmed === '') {
        return null;
    }
    $dt = DateTime::createFromFormat('Y-m-d', $trimmed);
    if (!$dt || $dt->format('Y-m-d') !== $trimmed) {
        sendJsonResponse(422, [
            'success' => false,
            'message' => 'Format tanggal tenggat harus YYYY-MM-DD.',
        ]);
    }
    return $trimmed;
}

function fetchTaskById(PDO $pdo, int $id): ?array
{
    $sql = 'SELECT
                t.id,
                t.category_id,
                c.name AS category_name,
                t.priority_id,
                p.code AS priority_code,
                p.label AS priority_label,
                t.title,
                t.notes,
                t.due_date,
                t.is_completed,
                t.created_at,
                t.updated_at
            FROM tasks t
            INNER JOIN categories c ON c.id = t.category_id
            INNER JOIN priorities p ON p.id = t.priority_id
            WHERE t.id = :id
            LIMIT 1';
    $stmt = $pdo->prepare($sql);
    $stmt->execute([':id' => $id]);
    $row = $stmt->fetch();
    if (!$row) {
        return null;
    }
    $row['id'] = (int) $row['id'];
    $row['category_id'] = (int) $row['category_id'];
    $row['priority_id'] = (int) $row['priority_id'];
    $row['is_completed'] = (bool) $row['is_completed'];
    return $row;
}

function ensureForeignKeysExist(PDO $pdo, int $categoryId, int $priorityId): void
{
    $catStmt = $pdo->prepare('SELECT id FROM categories WHERE id = :id LIMIT 1');
    $catStmt->execute([':id' => $categoryId]);
    if (!$catStmt->fetch()) {
        sendJsonResponse(422, [
            'success' => false,
            'message' => 'Kategori yang dipilih tidak ditemukan.',
        ]);
    }

    $prioStmt = $pdo->prepare('SELECT id FROM priorities WHERE id = :id LIMIT 1');
    $prioStmt->execute([':id' => $priorityId]);
    if (!$prioStmt->fetch()) {
        sendJsonResponse(422, [
            'success' => false,
            'message' => 'Prioritas yang dipilih tidak ditemukan.',
        ]);
    }
}

try {
    if ($method === 'GET') {
        $search = trim((string) ($_GET['q'] ?? ''));
        $status = (string) ($_GET['status'] ?? 'all');
        $categoryId = (string) ($_GET['category_id'] ?? 'all');
        $sort = (string) ($_GET['sort'] ?? 'newest');

        $where = [];
        $params = [];

        if ($search !== '') {
            $where[] = '(t.title LIKE :search_title OR COALESCE(t.notes, "") LIKE :search_notes)';
            $like = '%' . $search . '%';
            $params[':search_title'] = $like;
            $params[':search_notes'] = $like;
        }

        if ($status === 'active') {
            $where[] = 't.is_completed = 0';
        } elseif ($status === 'completed') {
            $where[] = 't.is_completed = 1';
        }

        if ($categoryId !== 'all' && ctype_digit($categoryId)) {
            $where[] = 't.category_id = :category_id';
            $params[':category_id'] = (int) $categoryId;
        }

        $whereSql = count($where) > 0 ? 'WHERE ' . implode(' AND ', $where) : '';

        switch ($sort) {
            case 'due_date':
                $orderSql = 'ORDER BY t.is_completed ASC, (t.due_date IS NULL) ASC, t.due_date ASC, t.id DESC';
                break;
            case 'priority':
                $orderSql = 'ORDER BY t.is_completed ASC, p.sort_order DESC, t.id DESC';
                break;
            case 'newest':
            default:
                $orderSql = 'ORDER BY t.is_completed ASC, t.created_at DESC, t.id DESC';
                break;
        }

        $sql = "SELECT
                    t.id,
                    t.category_id,
                    c.name AS category_name,
                    t.priority_id,
                    p.code AS priority_code,
                    p.label AS priority_label,
                    t.title,
                    t.notes,
                    t.due_date,
                    t.is_completed,
                    t.created_at,
                    t.updated_at
                FROM tasks t
                INNER JOIN categories c ON c.id = t.category_id
                INNER JOIN priorities p ON p.id = t.priority_id
                {$whereSql}
                {$orderSql}";

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        $tasks = $stmt->fetchAll();

        foreach ($tasks as &$task) {
            $task['id'] = (int) $task['id'];
            $task['category_id'] = (int) $task['category_id'];
            $task['priority_id'] = (int) $task['priority_id'];
            $task['is_completed'] = (bool) $task['is_completed'];
        }
        unset($task);

        $summaryStmt = $pdo->query(
            'SELECT
                COUNT(*) AS total,
                SUM(CASE WHEN is_completed = 0 THEN 1 ELSE 0 END) AS active,
                SUM(CASE WHEN is_completed = 1 THEN 1 ELSE 0 END) AS completed
             FROM tasks'
        );
        $summaryRow = $summaryStmt->fetch() ?: ['total' => 0, 'active' => 0, 'completed' => 0];

        $prioritiesStmt = $pdo->query('SELECT id, code, label, sort_order FROM priorities ORDER BY sort_order ASC');
        $priorities = $prioritiesStmt->fetchAll();

        sendJsonResponse(200, [
            'success' => true,
            'data' => [
                'tasks' => $tasks,
                'summary' => [
                    'total' => (int) ($summaryRow['total'] ?? 0),
                    'active' => (int) ($summaryRow['active'] ?? 0),
                    'completed' => (int) ($summaryRow['completed'] ?? 0),
                ],
                'priorities' => $priorities,
            ],
        ]);
    }

    if ($method === 'POST') {
        $input = readTaskJsonInput();
        $title = trim((string) ($input['title'] ?? ''));
        $notes = trim((string) ($input['notes'] ?? ''));
        $categoryId = (int) ($input['category_id'] ?? 0);
        $priorityId = (int) ($input['priority_id'] ?? 2);
        $dueDate = validateDateOrNull(isset($input['due_date']) ? (string) $input['due_date'] : null);

        if ($title === '') {
            sendJsonResponse(422, [
                'success' => false,
                'message' => 'Judul tugas wajib diisi.',
            ]);
        }

        if (mb_strlen($title) > 160) {
            sendJsonResponse(422, [
                'success' => false,
                'message' => 'Judul tugas maksimal 160 karakter.',
            ]);
        }

        if ($categoryId <= 0) {
            sendJsonResponse(422, [
                'success' => false,
                'message' => 'Kategori tugas wajib dipilih.',
            ]);
        }

        ensureForeignKeysExist($pdo, $categoryId, $priorityId);

        $stmt = $pdo->prepare(
            'INSERT INTO tasks (category_id, priority_id, title, notes, due_date)
             VALUES (:category_id, :priority_id, :title, :notes, :due_date)'
        );
        $stmt->execute([
            ':category_id' => $categoryId,
            ':priority_id' => $priorityId,
            ':title' => $title,
            ':notes' => $notes !== '' ? $notes : null,
            ':due_date' => $dueDate,
        ]);

        $newId = (int) $pdo->lastInsertId();
        $createdTask = fetchTaskById($pdo, $newId);

        sendJsonResponse(201, [
            'success' => true,
            'message' => 'Tugas berhasil ditambahkan.',
            'data' => $createdTask,
        ]);
    }

    if ($method === 'PUT' || $method === 'PATCH') {
        $input = readTaskJsonInput();
        $id = (int) ($_GET['id'] ?? $input['id'] ?? 0);

        if ($id <= 0) {
            sendJsonResponse(422, [
                'success' => false,
                'message' => 'ID tugas tidak valid.',
            ]);
        }

        $existing = fetchTaskById($pdo, $id);
        if (!$existing) {
            sendJsonResponse(404, [
                'success' => false,
                'message' => 'Tugas tidak ditemukan.',
            ]);
        }

        $title = array_key_exists('title', $input)
            ? trim((string) $input['title'])
            : $existing['title'];
        $notes = array_key_exists('notes', $input)
            ? trim((string) $input['notes'])
            : (string) ($existing['notes'] ?? '');
        $categoryId = array_key_exists('category_id', $input)
            ? (int) $input['category_id']
            : (int) $existing['category_id'];
        $priorityId = array_key_exists('priority_id', $input)
            ? (int) $input['priority_id']
            : (int) $existing['priority_id'];
        $dueDate = array_key_exists('due_date', $input)
            ? validateDateOrNull($input['due_date'] !== null ? (string) $input['due_date'] : null)
            : $existing['due_date'];
        $isCompleted = array_key_exists('is_completed', $input)
            ? ((bool) $input['is_completed'] ? 1 : 0)
            : ($existing['is_completed'] ? 1 : 0);

        if ($title === '') {
            sendJsonResponse(422, [
                'success' => false,
                'message' => 'Judul tugas tidak boleh kosong.',
            ]);
        }

        if (mb_strlen($title) > 160) {
            sendJsonResponse(422, [
                'success' => false,
                'message' => 'Judul tugas maksimal 160 karakter.',
            ]);
        }

        ensureForeignKeysExist($pdo, $categoryId, $priorityId);

        $stmt = $pdo->prepare(
            'UPDATE tasks
             SET category_id = :category_id,
                 priority_id = :priority_id,
                 title = :title,
                 notes = :notes,
                 due_date = :due_date,
                 is_completed = :is_completed
             WHERE id = :id'
        );
        $stmt->execute([
            ':category_id' => $categoryId,
            ':priority_id' => $priorityId,
            ':title' => $title,
            ':notes' => $notes !== '' ? $notes : null,
            ':due_date' => $dueDate,
            ':is_completed' => $isCompleted,
            ':id' => $id,
        ]);

        $updatedTask = fetchTaskById($pdo, $id);
        sendJsonResponse(200, [
            'success' => true,
            'message' => 'Tugas berhasil diperbarui.',
            'data' => $updatedTask,
        ]);
    }

    if ($method === 'DELETE') {
        $input = readTaskJsonInput();
        $id = (int) ($_GET['id'] ?? $input['id'] ?? 0);

        if ($id <= 0) {
            sendJsonResponse(422, [
                'success' => false,
                'message' => 'ID tugas tidak valid.',
            ]);
        }

        $stmt = $pdo->prepare('DELETE FROM tasks WHERE id = :id');
        $stmt->execute([':id' => $id]);

        if ($stmt->rowCount() === 0) {
            sendJsonResponse(404, [
                'success' => false,
                'message' => 'Tugas tidak ditemukan.',
            ]);
        }

        sendJsonResponse(200, [
            'success' => true,
            'message' => 'Tugas berhasil dihapus.',
        ]);
    }

    sendJsonResponse(405, [
        'success' => false,
        'message' => 'Metode HTTP tidak diizinkan.',
    ]);
} catch (PDOException $e) {
    error_log('[TodoApp Tasks API] ' . $e->getMessage());
    sendJsonResponse(500, [
        'success' => false,
        'message' => 'Terjadi kesalahan pada server saat memproses tugas.',
    ]);
}
