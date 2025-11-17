CREATE TABLE users (
    id INT PRIMARY KEY AUTO_INCREMENT,
    username VARCHAR(50) UNIQUE NOT NULL,
    password_hash VARCHAR(128) NOT NULL,
    role VARCHAR(20) DEFAULT 'student',
    location VARCHAR(100) DEFAULT 'College',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE stress_responses (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT,
    q1 TINYINT NOT NULL,
    q2 TINYINT NOT NULL,
    q3 TINYINT NOT NULL,
    q4 TINYINT NOT NULL,
    q5 TINYINT NOT NULL,
    q6 TINYINT NOT NULL,
    q7 TINYINT NOT NULL,
    q8 TINYINT NOT NULL,
    q9 TINYINT NOT NULL,
    q10 TINYINT NOT NULL,
    sleep_trouble TINYINT DEFAULT 0,
    headaches_fatigue TINYINT DEFAULT 0,
    overwhelmed_exams TINYINT DEFAULT 0,
    lonely_unsupported TINYINT DEFAULT 0,
    irritated_frustrated TINYINT DEFAULT 0,
    score INT NOT NULL,
    symptom_score INT NOT NULL,
    sentiment_score DECIMAL(4,3) DEFAULT 0.000,
    location VARCHAR(100) DEFAULT 'College',
    text_response TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_responses_user FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE stress_predictions (
    id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT,
    score INT NOT NULL,
    level VARCHAR(20) NOT NULL,
    symptom_score INT NOT NULL,
    model_version VARCHAR(50) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_predictions_user FOREIGN KEY (user_id) REFERENCES users(id)
);


