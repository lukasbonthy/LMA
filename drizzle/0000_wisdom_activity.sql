CREATE TABLE `wisdom_likes` (
	`clip` text NOT NULL,
	`actor` text NOT NULL,
	PRIMARY KEY(`clip`, `actor`)
);
--> statement-breakpoint
CREATE TABLE `wisdom_views` (
	`clip` text NOT NULL,
	`actor` text NOT NULL,
	`play_id` text NOT NULL,
	PRIMARY KEY(`clip`, `actor`, `play_id`)
);
