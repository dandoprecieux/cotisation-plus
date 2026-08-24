ALTER TABLE `contributions` ADD `commissionPercent` int DEFAULT 3 NOT NULL;--> statement-breakpoint
ALTER TABLE `pawaPayments` ADD `commissionPercent` int DEFAULT 3 NOT NULL;--> statement-breakpoint
UPDATE `contributions` INNER JOIN `collections` ON `contributions`.`collectionId` = `collections`.`id` SET `contributions`.`commissionPercent` = `collections`.`commissionPercent`;--> statement-breakpoint
UPDATE `pawaPayments` INNER JOIN `collections` ON `pawaPayments`.`collectionId` = `collections`.`id` SET `pawaPayments`.`commissionPercent` = `collections`.`commissionPercent`;
