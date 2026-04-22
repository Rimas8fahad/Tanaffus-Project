<?php
header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST');
header('Access-Control-Allow-Headers: Content-Type');

session_start();
require_once '../db.php';

$data   = json_decode(file_get_contents('php://input'), true);
$action = $data['action'] ?? '';
// ====== تسجيل حساب جديد ======
if ($action === 'register') {
    $firstName = trim($data['first_name'] ?? '');
    $lastName  = trim($data['last_name']  ?? '');
    $email     = trim($data['email']      ?? '');
    $password  = $data['password']        ?? '';

    if (!$firstName || !$email || !$password) {
        jsonResponse(['success' => false, 'message' => 'يرجى ملء جميع الحقول المطلوبة']);
    }
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        jsonResponse(['success' => false, 'message' => 'البريد الإلكتروني غير صحيح']);
    }
    if (strlen($password) < 6) {
        jsonResponse(['success' => false, 'message' => 'كلمة المرور يجب أن تكون 6 أحرف على الأقل']);
    }
    $stmt = $conn->prepare("SELECT id FROM users WHERE email = ?");
    $stmt->bind_param("s", $email);
    $stmt->execute();
    if ($stmt->get_result()->num_rows > 0) {
        jsonResponse(['success' => false, 'message' => 'هذا البريد مسجّل مسبقاً']);
    }
    $hashed = password_hash($password, PASSWORD_DEFAULT);
    $stmt   = $conn->prepare("INSERT INTO users (first_name, last_name, email, password) VALUES (?, ?, ?, ?)");
    $stmt->bind_param("ssss", $firstName, $lastName, $email, $hashed);

    if ($stmt->execute()) {
        $userId = $conn->insert_id;
        $_SESSION['user_id']    = $userId;
        $_SESSION['user_name']  = $firstName;
        $_SESSION['user_email'] = $email;
        jsonResponse([
            'success' => true,
            'message' => 'تم إنشاء الحساب بنجاح',
            'user'    => ['id' => $userId, 'firstName' => $firstName, 'lastName' => $lastName, 'email' => $email]
        ]);
    } else {
        jsonResponse(['success' => false, 'message' => 'حدث خطأ أثناء إنشاء الحساب']);
    }
}
elseif ($action === 'login') {
    $email    = trim($data['email']    ?? '');
    $password = $data['password']      ?? '';

    if (!$email || !$password) {
        jsonResponse(['success' => false, 'message' => 'يرجى إدخال البريد وكلمة المرور']);
    }

    $stmt = $conn->prepare("SELECT id, first_name, last_name, email, password FROM users WHERE email = ?");
    $stmt->bind_param("s", $email);
    $stmt->execute();
    $user = $stmt->get_result()->fetch_assoc();

    if (!$user || !password_verify($password, $user['password'])) {
        jsonResponse(['success' => false, 'message' => 'البريد أو كلمة المرور غير صحيحة']);
    }

    $_SESSION['user_id']    = $user['id'];
    $_SESSION['user_name']  = $user['first_name'];
    $_SESSION['user_email'] = $user['email'];
    $stmt2 = $conn->prepare("SELECT * FROM health_profiles WHERE user_id = ?");
    $stmt2->bind_param("i", $user['id']);
    $stmt2->execute();
    $profile = $stmt2->get_result()->fetch_assoc();

    jsonResponse([
        'success' => true,
        'user'    => [
            'id'        => $user['id'],
            'firstName' => $user['first_name'],
            'lastName'  => $user['last_name'],
            'name'      => $user['first_name'] . ' ' . $user['last_name'],
            'email'     => $user['email'],
        ],
        'profile' => $profile ? [
            'age'      => (int)$profile['age'],
            'gender'   => $profile['gender'],
            'severity' => $profile['severity'],
            'triggers' => json_decode($profile['triggers'] ?? '[]'),
            'meds'     => $profile['medications'],
            'city'     => $profile['city'],
        ] : null
    ]);
}
elseif ($action === 'logout') {
    session_destroy();
    jsonResponse(['success' => true, 'message' => 'تم تسجيل الخروج']);
}
elseif ($action === 'check') {
    if (isset($_SESSION['user_id'])) {
        jsonResponse(['success' => true, 'loggedIn' => true, 'userId' => $_SESSION['user_id']]);
    } else {
        jsonResponse(['success' => true, 'loggedIn' => false]);
    }
}

else {
    jsonResponse(['success' => false, 'message' => 'إجراء غير معروف'], 400);
}
