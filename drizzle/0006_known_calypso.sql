CREATE TABLE `associationSubscriptions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`depositId` varchar(36) NOT NULL,
	`amount` int NOT NULL,
	`phoneNumber` varchar(24) NOT NULL,
	`provider` varchar(64) NOT NULL,
	`country` varchar(3) NOT NULL,
	`currency` varchar(3) NOT NULL,
	`status` enum('pending','active','failed') NOT NULL DEFAULT 'pending',
	`providerStatus` varchar(64) NOT NULL,
	`providerTransactionId` varchar(160),
	`failureCode` varchar(120),
	`failureMessage` text,
	`startsAt` timestamp,
	`endsAt` timestamp,
	`activatedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `associationSubscriptions_id` PRIMARY KEY(`id`),
	CONSTRAINT `associationSubscriptions_depositId_unique` UNIQUE(`depositId`)
);
--> statement-breakpoint
ALTER TABLE `associationSubscriptions` ADD CONSTRAINT `associationSubscriptions_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;