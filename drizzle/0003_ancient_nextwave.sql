ALTER TABLE `entries` ADD `effective` integer DEFAULT false NOT NULL;--> statement-breakpoint
-- saídas de meses que já passaram aconteceram; as do mês atual e futuras ficam planejadas
UPDATE `entries` SET `effective` = 1 WHERE `type` = 'out' AND `month` < strftime('%Y-%m', 'now', 'localtime');
