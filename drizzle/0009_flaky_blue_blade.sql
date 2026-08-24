CREATE TABLE `collectionWithdrawals` (
	`id` int AUTO_INCREMENT NOT NULL,
	`collectionId` int NOT NULL,
	`organizerId` int NOT NULL,
	`destinationId` int NOT NULL,
	`payoutId` varchar(36) NOT NULL,
	`amount` int NOT NULL,
	`payoutFeeAmount` int NOT NULL DEFAULT 0,
	`currency` varchar(3) NOT NULL,
	`country` varchar(3) NOT NULL,
	`provider` varchar(64) NOT NULL,
	`phoneNumber` varchar(24) NOT NULL,
	`status` enum('pending_review','accepted','processing','completed','failed','cancelled') NOT NULL DEFAULT 'pending_review',
	`providerStatus` varchar(64) NOT NULL,
	`providerTransactionId` varchar(160),
	`failureCode` varchar(120),
	`failureMessage` text,
	`requestedAt` timestamp NOT NULL DEFAULT (now()),
	`acceptedAt` timestamp,
	`completedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `collectionWithdrawals_id` PRIMARY KEY(`id`),
	CONSTRAINT `collectionWithdrawals_payoutId_unique` UNIQUE(`payoutId`)
);
--> statement-breakpoint
CREATE TABLE `mobileMoneyDestinations` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`country` varchar(3) NOT NULL,
	`currency` varchar(3) NOT NULL,
	`provider` varchar(64) NOT NULL,
	`phoneNumber` varchar(24) NOT NULL,
	`status` enum('pending','verified','disabled') NOT NULL DEFAULT 'pending',
	`verifiedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `mobileMoneyDestinations_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `pawaPayments` MODIFY COLUMN `commissionPercent` int NOT NULL DEFAULT 3;--> statement-breakpoint
ALTER TABLE `collectionWithdrawals` ADD CONSTRAINT `collectionWithdrawals_collectionId_collections_id_fk` FOREIGN KEY (`collectionId`) REFERENCES `collections`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `collectionWithdrawals` ADD CONSTRAINT `collectionWithdrawals_organizerId_users_id_fk` FOREIGN KEY (`organizerId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `collectionWithdrawals` ADD CONSTRAINT `cw_destination_fk` FOREIGN KEY (`destinationId`) REFERENCES `mobileMoneyDestinations`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `mobileMoneyDestinations` ADD CONSTRAINT `mmd_user_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;
