<?php
header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, GET');
header('Access-Control-Allow-Headers: Content-Type');

session_start();
require_once '../db.php';

if (!isset($_SESSION['user_id'])) {
    jsonResponse(['success' => false, 'message' => 'غير مسجّل الدخول'], 401);
}

$userId = $_SESSION['user_id'];
$method = $_SERVER['REQUEST_METHOD'];
if ($method === 'GET') {
    $stmt = $conn->prepare("SELECT * FROM alerts WHERE user_id = ? ORDER BY created_at DESC");
    $stmt->bind_param("i", $userId);
    $stmt->execute();
    $result = $stmt->get_result();

    $alerts = [];
    while ($row = $result->fetch_assoc()) {
        $alerts[] = [
            'id'        => $row['id'],
            'city'      => $row['city'],
            'riskScore' => (int)$row['risk_score'],
            'level'     => $row['risk_level'],
            'label'     => $row['risk_label'],
            'temp'      => (float)$row['temperature'],
            'humidity'  => (int)$row['humidity'],
            'wind'      => (int)$row['wind_speed'],
            'aqi'       => (int)$row['aqi'],
            'pm25'      => (float)$row['pm25'],
            'condition' => $row['condition_text'],
            'date'      => (new DateTime($row['created_at']))->format('Y/m/d H:i'),
        ];
    }

    jsonResponse(['success' => true, 'alerts' => $alerts]);
}
elseif ($method === 'POST') {
    $data      = json_decode(file_get_contents('php://input'), true);
    $city      = trim($data['city']       ?? '');
    $riskScore = intval($data['riskScore'] ?? 0);
    $level     = $data['level']           ?? 'low';
    $label     = $data['label']           ?? '';
    $temp      = floatval($data['temp']   ?? 0);
    $humidity  = intval($data['humidity'] ?? 0);
    $wind      = intval($data['wind']     ?? 0);
    $aqi       = intval($data['aqi']      ?? 0);
    $pm25      = floatval($data['pm25']   ?? 0);
    $condition = $data['condition']       ?? '';

    if (!$city || !$level) {
        jsonResponse(['success' => false, 'message' => 'بيانات ناقصة']);
    }

    $stmt = $conn->prepare("INSERT INTO alerts (user_id, city, risk_score, risk_level, risk_label, temperature, humidity, wind_speed, aqi, pm25, condition_text) VALUES (?,?,?,?,?,?,?,?,?,?,?)");
    $stmt->bind_param("isissdiidds", $userId, $city, $riskScore, $level, $label, $temp, $humidity, $wind, $aqi, $pm25, $condition);

    if ($stmt->execute()) {
        jsonResponse(['success' => true, 'message' => 'تم حفظ التنبيه بنجاح', 'id' => $conn->insert_id]);
    } else {
        jsonResponse(['success' => false, 'message' => 'حدث خطأ أثناء الحفظ']);
    }
}
elseif ($method === 'DELETE') {
    $data = json_decode(file_get_contents('php://input'), true);
    $id   = intval($data['id'] ?? 0);

    if (!$id) {
        jsonResponse(['success' => false, 'message' => 'معرّف غير صحيح']);
    }
    $stmt = $conn->prepare("DELETE FROM alerts WHERE id = ? AND user_id = ?");
    $stmt->bind_param("ii", $id, $userId);
    $stmt->execute();

    if ($stmt->affected_rows > 0) {
        jsonResponse(['success' => true, 'message' => 'تم حذف التنبيه']);
    } else {
        jsonResponse(['success' => false, 'message' => 'التنبيه غير موجود']);
    }
}
