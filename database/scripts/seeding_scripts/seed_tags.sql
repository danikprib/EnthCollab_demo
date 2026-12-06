INSERT INTO "Tags" ("Name") VALUES 
('C#'), ('ASP.NET Core'), ('PostgreSQL'), ('JavaScript'), ('Electrical Engineering'), ('Computer Engineering'),
('Embedded C'), ('ESP32'), ('Python'), ('Computer Vision'), ('PCB Design'), ('CLI'), ('Firmware'),
('C++'), ('C'), ('STM32'), ('MSP430'), ('Arduino'), ('Raspberry Pi'), ('x86 Assembly'), ('Telemetry'),
('TypeScript'), ('Angular'), ('AI'), ('Machine Learning'), ('Blockchain'), ('Cryptography'), ('Cloud'),
('Documentation'), ('Web Dev'), ('Databases'), ('Neo4j'), ('Rust'), ('AWS'), ('Azure'), ('Linux'), ('SQL'),
('MAVLink'), ('ArduPilot'), ('RTOS'), ('CAN Bus'), ('LoRa'), ('KiCad'), ('Altium Designer'), ('Desktop'), ('GUI'),
('Power Electronics'), ('LiPo'), ('Mechanical Engineering'),  ('CAD'), ('macOS'), ('Windows'), ('Android'),
('React'), ('Flutter'), ('Docker'), ('Kubernetes'), ('Telemetry'), ('cv2'), ('PyTorch'), ('TensorFlow'), ('Testing'),
('Vulkan'), ('OpenGL'), ('Playwright'), ('Cypress'), ('Selenium'), ('Ethereum (ETH)'), ('Smart Contract'), ('Documentation'),
('Bitcoin (BTC)'), ('Solana (SOL)'), ('Cardano (ADA)'), ('CI/CD'), ('Git'), ('Aerodynamics'), ('DC Motors'), ('3D Printing'), ('I2C'), ('UART')
ON CONFLICT ("Name") DO NOTHING;