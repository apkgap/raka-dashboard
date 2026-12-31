package main

import (
	"context"
	"flag"
	"fmt"
	"net/mail"
	"os"
	"strings"

	"github.com/raka-gadget/raka-dashboard/backend/internal/auth"
	"github.com/raka-gadget/raka-dashboard/backend/internal/config"
	"github.com/raka-gadget/raka-dashboard/backend/internal/database"
	"github.com/raka-gadget/raka-dashboard/backend/internal/db"
)

func main() {
	email := flag.String("email", "", "user email")
	password := flag.String("password", "", "user password (min 8 characters)")
	role := flag.String("role", "owner", "role: owner, admin, manager, staff, viewer")
	reset := flag.Bool("reset", false, "update password for an existing user instead of creating a new one")
	flag.Parse()

	address, err := mail.ParseAddress(strings.TrimSpace(*email))
	if err != nil || address.Address != strings.TrimSpace(*email) {
		fail("invalid email")
	}
	if len(*password) < 8 {
		fail("password must be at least 8 characters")
	}

	validRoles := map[string]bool{
		"owner":   true,
		"admin":   true,
		"manager": true,
		"staff":   true,
		"viewer":  true,
	}
	if !validRoles[*role] {
		fail("invalid role")
	}

	cfg, err := config.Load()
	if err != nil {
		fail("load config: " + err.Error())
	}

	ctx := context.Background()
	pool, err := database.Open(ctx, cfg.DatabaseURL)
	if err != nil {
		fail("open database: " + err.Error())
	}
	defer pool.Close()

	hash, err := auth.HashPassword(*password)
	if err != nil {
		fail("hash password: " + err.Error())
	}

	normalizedEmail := strings.ToLower(strings.TrimSpace(*email))
	if *reset {
		var id int64
		var foundEmail, foundRole string
		err := pool.QueryRow(ctx,
			`UPDATE users SET password_hash = $1 WHERE lower(email) = $2 RETURNING id, email, role`,
			hash, normalizedEmail,
		).Scan(&id, &foundEmail, &foundRole)
		if err != nil {
			fail("reset password: " + err.Error())
		}
		fmt.Printf("updated password for user %d: %s (%s)\n", id, foundEmail, foundRole)
		return
	}

	user, err := db.New(pool).CreateUser(ctx, &db.CreateUserParams{
		Email:        normalizedEmail,
		PasswordHash: hash,
		Role:         *role,
	})
	if err != nil {
		fail("create user: " + err.Error())
	}

	fmt.Printf("created user %d: %s (%s)\n", user.ID, user.Email, user.Role)
}

func fail(message string) {
	fmt.Fprintln(os.Stderr, message)
	os.Exit(1)
}