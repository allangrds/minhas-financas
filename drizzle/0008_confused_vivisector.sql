CREATE TABLE `recurrence_changes` (
	`recurrence_id` integer NOT NULL,
	`month` text NOT NULL,
	`name` text NOT NULL,
	`cents` integer NOT NULL,
	`category_id` integer NOT NULL,
	PRIMARY KEY(`recurrence_id`, `month`),
	FOREIGN KEY (`recurrence_id`) REFERENCES `recurrences`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `recurrence_exceptions` (
	`recurrence_id` integer NOT NULL,
	`month` text NOT NULL,
	`skipped` integer DEFAULT false NOT NULL,
	`name` text,
	`cents` integer,
	`category_id` integer,
	PRIMARY KEY(`recurrence_id`, `month`),
	FOREIGN KEY (`recurrence_id`) REFERENCES `recurrences`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `recurrences` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`type` text NOT NULL,
	`user_id` integer NOT NULL,
	`start_month` text NOT NULL,
	`end_month` text,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
