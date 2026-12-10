package main

import (
	"context"
	"database/sql"
	"flag"
	"fmt"
	"os"
	"time"

	_ "github.com/jackc/pgx/v5/stdlib"
	"github.com/pressly/goose/v3"

	"github.com/raka-gadget/raka-dashboard/backend/internal/config"
)

func main() {
	dir := flag.String("dir", "migrations", "migration directory")
	command := flag.String("command", "up", "goose command: up, down, status, version")
	flag.Parse()

	cfg, err := config.Load()
	if err != nil {
		fail("load config: " + err.Error())
	}

	db, err := sql.Open("pgx", cfg.DatabaseURL)
	if err != nil {
		fail("open database: " + err.Error())
	}
	defer db.Close()

	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()

	if err := db.PingContext(ctx); err != nil {
		fail("ping database: " + err.Error())
	}

	if err := goose.SetDialect("postgres"); err != nil {
		fail("set goose dialect: " + err.Error())
	}

	if err := goose.RunContext(ctx, *command, db, *dir, flag.Args()...); err != nil {
		fail("run migration: " + err.Error())
	}
}

func fail(message string) {
	fmt.Fprintln(os.Stderr, message)
	os.Exit(1)
}