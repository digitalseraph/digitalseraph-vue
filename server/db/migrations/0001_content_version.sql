CREATE TABLE `content_version` (
	`id` integer PRIMARY KEY NOT NULL,
	`token` text NOT NULL
);
--> statement-breakpoint
INSERT INTO `content_version` (`id`, `token`) VALUES (1, lower(hex(randomblob(8))));
--> statement-breakpoint
CREATE TRIGGER `about_insert_version` AFTER INSERT ON `about` WHEN NEW.`data` IS NOT NULL
BEGIN
	UPDATE `content_version` SET `token` = lower(hex(randomblob(8))) WHERE `id` = 1;
END;
--> statement-breakpoint
CREATE TRIGGER `about_update_version` AFTER UPDATE OF `data`, `body_ast`, `published_at` ON `about`
BEGIN
	UPDATE `content_version` SET `token` = lower(hex(randomblob(8))) WHERE `id` = 1;
END;
--> statement-breakpoint
CREATE TRIGGER `about_delete_version` AFTER DELETE ON `about` WHEN OLD.`data` IS NOT NULL
BEGIN
	UPDATE `content_version` SET `token` = lower(hex(randomblob(8))) WHERE `id` = 1;
END;
--> statement-breakpoint
CREATE TRIGGER `resume_insert_version` AFTER INSERT ON `resume` WHEN NEW.`data` IS NOT NULL
BEGIN
	UPDATE `content_version` SET `token` = lower(hex(randomblob(8))) WHERE `id` = 1;
END;
--> statement-breakpoint
CREATE TRIGGER `resume_update_version` AFTER UPDATE OF `data`, `published_at` ON `resume`
BEGIN
	UPDATE `content_version` SET `token` = lower(hex(randomblob(8))) WHERE `id` = 1;
END;
--> statement-breakpoint
CREATE TRIGGER `resume_delete_version` AFTER DELETE ON `resume` WHEN OLD.`data` IS NOT NULL
BEGIN
	UPDATE `content_version` SET `token` = lower(hex(randomblob(8))) WHERE `id` = 1;
END;
--> statement-breakpoint
CREATE TRIGGER `site_insert_version` AFTER INSERT ON `site` WHEN NEW.`data` IS NOT NULL
BEGIN
	UPDATE `content_version` SET `token` = lower(hex(randomblob(8))) WHERE `id` = 1;
END;
--> statement-breakpoint
CREATE TRIGGER `site_update_version` AFTER UPDATE OF `data`, `published_at` ON `site`
BEGIN
	UPDATE `content_version` SET `token` = lower(hex(randomblob(8))) WHERE `id` = 1;
END;
--> statement-breakpoint
CREATE TRIGGER `site_delete_version` AFTER DELETE ON `site` WHEN OLD.`data` IS NOT NULL
BEGIN
	UPDATE `content_version` SET `token` = lower(hex(randomblob(8))) WHERE `id` = 1;
END;
--> statement-breakpoint
CREATE TRIGGER `work_insert_version` AFTER INSERT ON `work` WHEN NEW.`status` = 'published'
BEGIN
	UPDATE `content_version` SET `token` = lower(hex(randomblob(8))) WHERE `id` = 1;
END;
--> statement-breakpoint
CREATE TRIGGER `work_update_version` AFTER UPDATE OF `slug`, `status`, `title`, `year`, `role`, `stack`, `cover`, `featured`, `summary`, `links`, `body_ast`, `published_at` ON `work`
BEGIN
	UPDATE `content_version` SET `token` = lower(hex(randomblob(8))) WHERE `id` = 1;
END;
--> statement-breakpoint
CREATE TRIGGER `work_delete_version` AFTER DELETE ON `work` WHEN OLD.`status` = 'published'
BEGIN
	UPDATE `content_version` SET `token` = lower(hex(randomblob(8))) WHERE `id` = 1;
END;
--> statement-breakpoint
CREATE TRIGGER `writing_insert_version` AFTER INSERT ON `writing` WHEN NEW.`status` = 'published'
BEGIN
	UPDATE `content_version` SET `token` = lower(hex(randomblob(8))) WHERE `id` = 1;
END;
--> statement-breakpoint
CREATE TRIGGER `writing_update_version` AFTER UPDATE OF `slug`, `status`, `title`, `date`, `tags`, `excerpt`, `body_ast`, `published_at` ON `writing`
BEGIN
	UPDATE `content_version` SET `token` = lower(hex(randomblob(8))) WHERE `id` = 1;
END;
--> statement-breakpoint
CREATE TRIGGER `writing_delete_version` AFTER DELETE ON `writing` WHEN OLD.`status` = 'published'
BEGIN
	UPDATE `content_version` SET `token` = lower(hex(randomblob(8))) WHERE `id` = 1;
END;
