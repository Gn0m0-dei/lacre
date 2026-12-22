package lacre_test

// #region quick-start
import (
	"fmt"
	"log"
	"os"

	lacre "github.com/Gn0m0-dei/lacre/ports/go"
)

// #endregion

func Example() {
	// #region quick-start
	links, err := lacre.New(os.Getenv("LACRE_PASSPHRASE"))
	if err != nil {
		log.Fatal(err)
	}

	token, err := links.Seal(map[string]any{
		"status":   []string{"active", "pending"},
		"minPrice": 20,
		"search":   "lamp",
		"page":     3,
	})
	if err != nil {
		log.Fatal(err)
	}

	opened, err := links.Open(token)
	if err != nil {
		log.Fatal(err)
	}
	filters, _ := opened.Value.(map[string]any)
	fmt.Println(filters["search"], filters["page"])
	// #endregion
	fmt.Println(filters, opened.ExpiresAt.IsZero())
	// Output:
	// lamp 3
	// map[minPrice:20 page:3 search:lamp status:[active pending]] true
}
