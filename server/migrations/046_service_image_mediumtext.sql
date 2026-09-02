-- Catalogue photos are stored as data URLs; TEXT (64KB) overflows on a typical JPEG.

ALTER TABLE services
  MODIFY COLUMN image_url MEDIUMTEXT NULL;

ALTER TABLE catalogue_packages
  MODIFY COLUMN image_url MEDIUMTEXT NULL;
