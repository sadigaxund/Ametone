# Notices (NTC)

How the app says that something happened, goes on, or needs an answer: toasts, the status pill, cards.
Code: `app/toast.tsx`, `app/TopPill.tsx` (the pill's look), `app/StatusPill.tsx` (which one shows), `app/serverBack.ts`.

- **NTC-01** Three kinds, told apart by what they ask for. A **toast** says that something happened and leaves by itself (VIS-11, VIS-22, VIS-23). The **status pill** says what goes on meanwhile and stays as long as it is true. A **card** in the page asks for an answer or names something only the user can settle: Needs an Update, Can't Open Your Music Folder, the question about a new folder's tracks. Nothing that begins or ends by itself is a card: a notice never moves the page.
- **NTC-02** There is one pill, centred under the top bar, on every page, and never two side by side. What matters most has the place:

  | Order | Pill | Shows while | On the pill | Its details |
  |---|---|---|---|---|
  | 1 | Library Away | the server does not answer (PHN-12), or it answers and its music folder is away (LIB-63) | Retry | which of the two it is, what is shown meanwhile, how many changes wait |
  | 2 | Importing 4 of 10, then "2 tracks not imported" | the import queue works, or tracks could not be imported (IMP-81) | a ring | the list, Stop or Clear, Try Again |
  | 3 | Searching 3 of 6, then "6 Songs Searched" | songs are looked up, or their details wait for Save or Discard (LIB-75) | a ring, then a magnifier | the list; a press opens it |
  | 4 | 3 Changes Waiting | the server is there and has not taken changes for 3 minutes (SRV-40) | nothing to press | that they are safe and go by themselves |

- **NTC-03** Together:

  | What happens | What shows |
  |---|---|
  | The library goes away during an import | Library Away takes the place; the count would be old. The server goes on if it can. |
  | The library is back | Its pill goes, the lists load again, and the import's pill is back with the count of now, or the end of the run. |
  | Changes wait and the library is away | One pill; the changes are a line in its details. |
  | Changes wait and an import runs | The import's pill; the changes show after it. |
  | The server and the music folder are both away | Library Away, its details name the server. |
  | A toast comes while a pill shows | The toast stands under the pill, centred too. |
  | A pill comes or goes | Nothing on the page moves; toasts on screen move to their place. |

- **NTC-04** Library Away shows whole for 5 seconds, then only its icon, so it does not cover the page. A press opens the details with Retry. It goes by itself when the library answers: the app asks the server again and again by itself, and Retry asks at once.
- **NTC-05** The pill of Search Details also shows whole for 5 seconds each time it says something new, then only its icon. A press on a pill opens its details: a sheet on a phone (Back closes it), a panel under the pill on a computer.
- **NTC-06** An import whose server does not answer shows no count, and the app keeps asking: the pill never stands still on an old number.
- **NTC-07** The desktop app started without its music folder has an empty page with a card: Try Again and Choose Another Folder (DSK, LIB-63). No pill beside it.

Guards: `frontend/tests/import-pill-check.mjs` (order, place, toasts, shrinking, an import that loses its server), `missing-files-check.mjs` (the folder), `waiting-changes-check.mjs` (changes), `slow-answer-check.mjs` (slow is not away).
