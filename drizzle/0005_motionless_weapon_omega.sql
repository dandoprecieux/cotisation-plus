CREATE TABLE `pawaPayments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`depositId` varchar(36) NOT NULL,
	`collectionId` int NOT NULL,
	`amount` int NOT NULL,
	`contributorName` varchar(120) NOT NULL,
	`message` text,
	`phoneNumber` varchar(24) NOT NULL,
	`provider` varchar(64) NOT NULL,
	`country` varchar(3) NOT NULL,
	`currency` varchar(3) NOT NULL,
	`status` enum('pending','completed','failed') NOT NULL DEFAULT 'pending',
	`providerStatus` varchar(64) NOT NULL,
	`providerTransactionId` varchar(160),
	`failureCode` varchar(120),
	`failureMessage` text,
	`completedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `pawaPayments_id` PRIMARY KEY(`id`),
	CONSTRAINT `pawaPayments_depositId_unique` UNIQUE(`depositId`)
);
--> statement-breakpoint
ALTER TABLE `contributions` ADD `paymentId` varchar(36);--> statement-breakpoint
ALTER TABLE `contributions` ADD CONSTRAINT `contributions_paymentId_unique` UNIQUE(`paymentId`);--> statement-breakpoint
ALTER TABLE `pawaPayments` ADD CONSTRAINT `pawaPayments_collectionId_collections_id_fk` FOREIGN KEY (`collectionId`) REFERENCES `collections`(`id`) ON DELETE cascade ON UPDATE no action;