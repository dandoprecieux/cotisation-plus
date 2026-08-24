CREATE TABLE `organizerSettings` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`showContributorList` boolean NOT NULL DEFAULT true,
	`showContributionMessages` boolean NOT NULL DEFAULT true,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `organizerSettings_id` PRIMARY KEY(`id`),
	CONSTRAINT `organizerSettings_userId_unique` UNIQUE(`userId`)
);
--> statement-breakpoint
ALTER TABLE `organizerSettings` ADD CONSTRAINT `organizerSettings_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;