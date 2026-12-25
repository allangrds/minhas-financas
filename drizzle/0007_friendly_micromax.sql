ALTER TABLE `users` ADD `toured` integer DEFAULT false NOT NULL;
--> statement-breakpoint
-- quem já usava o app não precisa ver o tour
UPDATE `users` SET `toured` = 1;
