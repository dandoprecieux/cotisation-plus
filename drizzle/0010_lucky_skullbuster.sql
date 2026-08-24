ALTER TABLE `contributions` ADD `sourceAmount` int;--> statement-breakpoint
ALTER TABLE `contributions` ADD `sourceCurrency` varchar(3);--> statement-breakpoint
ALTER TABLE `contributions` ADD `exchangeRateToXof` decimal(18,8);--> statement-breakpoint
ALTER TABLE `contributions` ADD `exchangeQuotedAt` timestamp;--> statement-breakpoint
ALTER TABLE `pawaPayments` ADD `sourceAmount` int;--> statement-breakpoint
ALTER TABLE `pawaPayments` ADD `sourceCurrency` varchar(3);--> statement-breakpoint
ALTER TABLE `pawaPayments` ADD `exchangeRateToXof` decimal(18,8);--> statement-breakpoint
ALTER TABLE `pawaPayments` ADD `exchangeQuotedAt` timestamp;