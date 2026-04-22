CREATE DATABASE IF NOT EXISTS tanaffas_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE tanaffas_db;

-- ====== جدول المستخدمين ======
CREATE TABLE IF NOT EXISTS users (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    first_name  VARCHAR(50)  NOT NULL,
    last_name   VARCHAR(50)  DEFAULT '',
    email       VARCHAR(100) NOT NULL UNIQUE,
    password    VARCHAR(255) NOT NULL,
    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ====== جدول الملفات الصحية ======
CREATE TABLE IF NOT EXISTS health_profiles (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    user_id     INT NOT NULL,
    age         INT NOT NULL,
    gender      ENUM('male','female','') DEFAULT '',
    severity    ENUM('mild','moderate','severe') DEFAULT 'moderate',
    triggers    TEXT,
    medications TEXT,
    city        VARCHAR(100),
    updated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS alerts (
    id          INT AUTO_INCREMENT PRIMARY KEY,
    user_id     INT NOT NULL,
    city        VARCHAR(100) NOT NULL,
    risk_score  INT NOT NULL,
    risk_level  ENUM('low','medium','high') NOT NULL,
    risk_label  VARCHAR(20)  NOT NULL,
    temperature DECIMAL(5,1),
    humidity    INT,
    wind_speed  INT,
    aqi         INT,
    pm25        DECIMAL(6,2),
    condition_text VARCHAR(100),
    created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
