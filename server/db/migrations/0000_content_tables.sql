CREATE TABLE `about` (
	`id` integer PRIMARY KEY NOT NULL,
	`data` text,
	`draft` text,
	`draft_updated_at` integer,
	`published_at` integer,
	`body_md` text,
	`body_ast` text
);
--> statement-breakpoint
CREATE TABLE `resume` (
	`id` integer PRIMARY KEY NOT NULL,
	`data` text,
	`draft` text,
	`draft_updated_at` integer,
	`published_at` integer
);
--> statement-breakpoint
CREATE TABLE `site` (
	`id` integer PRIMARY KEY NOT NULL,
	`data` text,
	`draft` text,
	`draft_updated_at` integer,
	`published_at` integer
);
--> statement-breakpoint
CREATE TABLE `work` (
	`slug` text PRIMARY KEY NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`title` text,
	`year` integer,
	`role` text,
	`stack` text,
	`cover` text,
	`featured` integer,
	`summary` text,
	`links` text,
	`body_md` text,
	`body_ast` text,
	`draft` text,
	`draft_updated_at` integer,
	`published_at` integer
);
--> statement-breakpoint
CREATE TABLE `writing` (
	`slug` text PRIMARY KEY NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`title` text,
	`date` text,
	`tags` text,
	`excerpt` text,
	`body_md` text,
	`body_ast` text,
	`draft` text,
	`draft_updated_at` integer,
	`published_at` integer
);
