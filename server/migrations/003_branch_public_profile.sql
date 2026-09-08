-- Public branch profile: banner, description, town, weekly hours, and a
-- dedicated "main" location type (alongside branch and warehouse).
-- MariaDB-safe DROP CONSTRAINT. Idempotent column adds.

SET @chk := (
  SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
   WHERE TABLE_SCHEMA = DATABASE()
     AND TABLE_NAME = 'branches'
     AND CONSTRAINT_NAME = 'chk_branch_type'
);
SET @sql := IF(@chk > 0,
  'ALTER TABLE branches DROP CONSTRAINT chk_branch_type',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

ALTER TABLE branches
  ADD CONSTRAINT chk_branch_type CHECK (location_type IN ('main','branch','warehouse'));

SET @col := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'branches' AND COLUMN_NAME = 'town'
);
SET @sql := IF(@col = 0,
  'ALTER TABLE branches ADD COLUMN town VARCHAR(100) NULL AFTER address',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @col := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'branches' AND COLUMN_NAME = 'description'
);
SET @sql := IF(@col = 0,
  'ALTER TABLE branches ADD COLUMN description TEXT NULL AFTER email',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @col := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'branches' AND COLUMN_NAME = 'image_url'
);
SET @sql := IF(@col = 0,
  'ALTER TABLE branches ADD COLUMN image_url TEXT NULL AFTER description',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @col := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
   WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'branches' AND COLUMN_NAME = 'opening_hours'
);
SET @sql := IF(@col = 0,
  'ALTER TABLE branches ADD COLUMN opening_hours JSON NULL AFTER image_url',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
