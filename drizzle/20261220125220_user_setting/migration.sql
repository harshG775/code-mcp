CREATE TABLE `user_setting` (
	`user_id` text PRIMARY KEY,
	`require_bash_approval` integer DEFAULT true NOT NULL,
	CONSTRAINT `fk_user_setting_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
