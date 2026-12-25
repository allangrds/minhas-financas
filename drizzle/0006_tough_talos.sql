ALTER TABLE `users` ADD `onboarded` integer DEFAULT false NOT NULL;
--> statement-breakpoint
-- quem já usava o app não precisa ver o guia
UPDATE `users` SET `onboarded` = 1;
