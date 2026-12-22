package lacre_test

// #region errors
import (
	"encoding/json"
	"errors"
	"net/http"

	lacre "github.com/Gn0m0-dei/lacre/ports/go"
)

// #endregion

import (
	"net/http/httptest"
	"net/url"
	"testing"
	"testing/synctest"
	"time"
)

// #region errors
func openFilters(links *lacre.Lacre) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		opened, err := links.Open(r.URL.Query().Get("filters"))
		switch {
		case errors.Is(err, lacre.ErrExpired):
			http.Error(w, "This link has expired", http.StatusGone)
		case errors.Is(err, lacre.ErrToken):
			http.Error(w, "Not found", http.StatusNotFound)
		case err != nil:
			http.Error(w, "Internal server error", http.StatusInternalServerError)
		default:
			json.NewEncoder(w).Encode(opened.Value)
		}
	}
}

// #endregion

func TestOpenFilters(t *testing.T) {
	links := linksFromEnvironment()
	synctest.Test(t, func(t *testing.T) {
		token, err := links.Seal(map[string]any{"page": 3}, lacre.ExpiresIn(time.Minute))
		if err != nil {
			t.Fatalf("Seal error = %v", err)
		}
		assertAnswer(t, links, token, http.StatusOK, "{\"page\":3}\n")
		assertAnswer(t, links, token[1:], http.StatusNotFound, "Not found\n")
		time.Sleep(61 * time.Second)
		assertAnswer(t, links, token, http.StatusGone, "This link has expired\n")
		assertAnswer(t, new(lacre.Lacre), token, http.StatusInternalServerError, "Internal server error\n")
	})
}

func assertAnswer(t *testing.T, links *lacre.Lacre, token string, status int, body string) {
	t.Helper()
	answer := httptest.NewRecorder()
	openFilters(links)(answer, httptest.NewRequest(http.MethodGet, "/?filters="+url.QueryEscape(token), nil))
	if answer.Code != status || answer.Body.String() != body {
		t.Errorf("answer = %d %q, want %d %q", answer.Code, answer.Body, status, body)
	}
}
