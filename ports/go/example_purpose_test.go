package lacre_test

// #region purpose
import (
	"fmt"
	"log"

	lacre "github.com/Gn0m0-dei/lacre/ports/go"
)

// #endregion

func ExamplePurpose() {
	links := linksFromEnvironment()

	// #region purpose
	token, err := links.Seal(map[string]any{"invoice": 1042}, lacre.Purpose("invoice"))
	if err != nil {
		log.Fatal(err)
	}

	opened, err := links.Open(token, lacre.Purpose("invoice"))
	if err != nil {
		log.Fatal(err)
	}
	fmt.Println(opened.Value)
	// #endregion
	_, err = links.Open(token)
	fmt.Println(err)
	// Output:
	// map[invoice:1042]
	// lacre: invalid token
}
