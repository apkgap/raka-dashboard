package main

import (
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/raka-gadget/raka-dashboard/backend/internal/config"
	"github.com/raka-gadget/raka-dashboard/backend/internal/database"
	"github.com/raka-gadget/raka-dashboard/backend/internal/importexport"
)

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, "import-products:", err)
		os.Exit(1)
	}
}

func run() error {
	manifestPath := flag.String("manifest", "data/products/manifest.json", "path to the curated product manifest")
	apply := flag.Bool("apply", false, "write changes; without it the run is a dry run")
	create := flag.Bool("create", false, "create products that have no unambiguous catalog match")
	flag.Parse()

	manifest, err := importexport.LoadManifest(*manifestPath)
	if err != nil {
		return err
	}

	cfg, err := config.Load()
	if err != nil {
		return err
	}

	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()

	pool, err := database.Open(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer pool.Close()

	var store importexport.Store = importexport.NewPGStore(pool)
	var tx pgx.Tx
	if *apply {
		tx, err = pool.Begin(ctx)
		if err != nil {
			return fmt.Errorf("begin transaction: %w", err)
		}
		defer tx.Rollback(ctx)
		store = importexport.NewPGStore(tx)
	}

	report, runErr := importexport.Run(ctx, store, manifest, importexport.RunOptions{
		Apply:       *apply,
		AllowCreate: *create,
	})

	if runErr == nil && *apply {
		if err := tx.Commit(ctx); err != nil {
			return fmt.Errorf("commit transaction: %w", err)
		}
	}

	printReport(report)
	return runErr
}

func printReport(report importexport.Report) {
	encoder := json.NewEncoder(os.Stdout)
	encoder.SetIndent("", "  ")
	if err := encoder.Encode(report); err != nil {
		fmt.Fprintln(os.Stderr, "encode report:", err)
	}
}
