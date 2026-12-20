CREATE TABLE `client_grant` (
	`user_id` text NOT NULL,
	`client_id` text NOT NULL,
	`level` text NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	CONSTRAINT `client_grant_pk` PRIMARY KEY(`user_id`, `client_id`),
	CONSTRAINT `fk_client_grant_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `client_grant_userId_idx` ON `client_grant` (`user_id`);