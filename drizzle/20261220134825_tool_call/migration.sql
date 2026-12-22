CREATE TABLE `tool_call` (
	`id` text PRIMARY KEY,
	`user_id` text NOT NULL,
	`workspace_id` text,
	`workspace_name` text,
	`client_id` text NOT NULL,
	`client_name` text NOT NULL,
	`tool` text NOT NULL,
	`target` text NOT NULL,
	`status` text NOT NULL,
	`error` text,
	`started_at` integer NOT NULL,
	`duration_ms` integer,
	CONSTRAINT `fk_tool_call_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `tool_call_user_started_idx` ON `tool_call` (`user_id`,`started_at`);--> statement-breakpoint
CREATE INDEX `tool_call_workspace_started_idx` ON `tool_call` (`user_id`,`workspace_id`,`started_at`);