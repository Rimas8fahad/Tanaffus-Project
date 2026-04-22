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
    $stmt = $conn->prepare("SELECT * FROM health_profiles WHERE user_id = ?");
    $stmt->bind_param("i", $userId);
    $stmt->execute();
    $profile = $stmt->get_result()->fetch_assoc();

    if ($profile) {
        jsonResponse([
            'success' => true,
            'profile' => [
                'age'      => (int)$profile['age'],
                'gender'   => $profile['gender'],
                'severity' => $profile['severity'],
                'triggers' => json_decode($profile['triggers'] ?? '[]'),
                'meds'     => $profile['medications'],
                'city'     => $profile['city'],
            ]
        ]);
    } else {
        jsonResponse(['success' => true, 'profile' => null]);
    }
}
elseif ($method === 'POST') {
    $data     = json_decode(file_get_contents('php://input'), true);
    $age      = intval($data['age']      ?? 0);
    $gender   = $data['gender']          ?? '';
    $severity = $data['severity']        ?? 'moderate';
    $triggers = json_encode($data['triggers'] ?? []);
    $meds     = $data['meds']            ?? '';
    $city     = trim($data['city']       ?? '');

    if (!$age || !$city) {
        jsonResponse(['success' => false, 'message' => 'يرجى إدخال العمر والمدينة']);
    }
    $stmt = $conn->prepare("SELECT id FROM health_profiles WHERE user_id = ?");
    $stmt->bind_param("i", $userId);
    $stmt->execute();
    $exists = $stmt->get_result()->num_rows > 0;

    if ($exists) {
        
        $stmt = $conn->prepare("UPDATE health_profiles SET age=?, gender=?, severity=?, triggers=?, medications=?, city=? WHERE user_id=?");
        $stmt->bind_param("isssssi", $age, $gender, $severity, $triggers, $meds, $city, $userId);
    } else {
      
        $stmt = $conn->prepare("INSERT INTO health_profiles (user_id, age, gender, severity, triggers, medications, city) VALUES (?,?,?,?,?,?,?)");
        $stmt->bind_param("iisssss", $userId, $age, $gender, $severity, $triggers, $meds, $city);
    }

    if ($stmt->execute()) {
        jsonResponse(['success' => true, 'message' => 'تم حفظ الملف الصحي بنجاح']);
    } else {
        jsonResponse(['success' => false, 'message' => 'حدث خطأ أثناء الحفظ']);
    }
}
