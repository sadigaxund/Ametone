// Study's pictures: five that come with the app (credits beside them) and your own (ownPicture.ts).
import books from "./pictures/books.jpg";
import booksS from "./pictures/books-s.jpg";
import fire from "./pictures/fire.jpg";
import fireS from "./pictures/fire-s.jpg";
import harbour from "./pictures/harbour.jpg";
import harbourS from "./pictures/harbour-s.jpg";
import hills from "./pictures/hills.jpg";
import hillsS from "./pictures/hills-s.jpg";
import rain from "./pictures/rain.jpg";
import rainS from "./pictures/rain-s.jpg";

export const PICTURES = [
  { id: "rain", name: "Rain on Glass", url: rain, small: rainS },
  { id: "fire", name: "By the Fire", url: fire, small: fireS },
  { id: "books", name: "Old Books", url: books, small: booksS },
  { id: "hills", name: "Misty Hills", url: hills, small: hillsS },
  { id: "harbour", name: "Harbour", url: harbour, small: harbourS },
] as const;
