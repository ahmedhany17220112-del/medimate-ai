CREATE TABLE `app_users` (
	`id` int AUTO_INCREMENT NOT NULL,
	`email` varchar(320),
	`passwordHash` varchar(255),
	`name` varchar(160) NOT NULL,
	`role` enum('caregiver','senior') NOT NULL,
	`phone` varchar(40),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `app_users_id` PRIMARY KEY(`id`),
	CONSTRAINT `app_users_email_unique` UNIQUE(`email`)
);
--> statement-breakpoint
CREATE TABLE `assistant_messages` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`familyMemberId` int,
	`role` varchar(20) NOT NULL,
	`content` text NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `assistant_messages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `care_alerts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`familyMemberId` int NOT NULL,
	`seniorUserId` int,
	`caregiverId` int NOT NULL,
	`type` varchar(60) NOT NULL DEFAULT 'help',
	`message` text NOT NULL,
	`status` enum('open','read','responded') NOT NULL DEFAULT 'open',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`respondedAt` timestamp,
	CONSTRAINT `care_alerts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `family_invites` (
	`id` int AUTO_INCREMENT NOT NULL,
	`caregiverId` int NOT NULL,
	`familyMemberId` int,
	`relation` enum('father','mother','other') NOT NULL DEFAULT 'other',
	`codeHash` varchar(255) NOT NULL,
	`status` enum('pending','used','expired','revoked') NOT NULL DEFAULT 'pending',
	`expiresAt` timestamp NOT NULL,
	`usedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `family_invites_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `family_members` (
	`id` int AUTO_INCREMENT NOT NULL,
	`caregiverId` int NOT NULL,
	`seniorUserId` int,
	`name` varchar(160) NOT NULL,
	`relation` enum('father','mother','other') NOT NULL DEFAULT 'other',
	`notes` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `family_members_id` PRIMARY KEY(`id`),
	CONSTRAINT `family_members_seniorUserId_unique` UNIQUE(`seniorUserId`)
);
--> statement-breakpoint
CREATE TABLE `medication_logs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`medicationId` int NOT NULL,
	`medName` varchar(200) NOT NULL,
	`familyMemberId` int NOT NULL,
	`caregiverId` int NOT NULL,
	`scheduledDate` varchar(20) NOT NULL,
	`scheduledTime` varchar(10) NOT NULL,
	`status` enum('confirmed','awaiting','reminder_sent','alert_sent','snoozed') NOT NULL DEFAULT 'awaiting',
	`confirmedAt` timestamp,
	`confirmedBy` varchar(160),
	`notes` text,
	`snoozeUntil` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `medication_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `medications` (
	`id` int AUTO_INCREMENT NOT NULL,
	`caregiverId` int NOT NULL,
	`familyMemberId` int NOT NULL,
	`name` varchar(200) NOT NULL,
	`strength` varchar(120),
	`dose` varchar(200),
	`instructions` text,
	`notes` text,
	`imageUrl` text,
	`timesJson` text NOT NULL,
	`startDate` varchar(20) NOT NULL,
	`endDate` varchar(20),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `medications_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `prescriptions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`caregiverId` int NOT NULL,
	`familyMemberId` int,
	`imageData` text,
	`extractedJson` text,
	`status` varchar(40) NOT NULL DEFAULT 'pending_review',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `prescriptions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tokenHash` varchar(255) NOT NULL,
	`userId` int NOT NULL,
	`expiresAt` timestamp NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `sessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `sessions_tokenHash_unique` UNIQUE(`tokenHash`)
);
