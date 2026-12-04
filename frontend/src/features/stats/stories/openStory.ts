import type { Story } from "@/api";
import { openStatsList } from "../statsList";
import { storyListTitle } from "./look";

export const openStory = (s: Story) => openStatsList({ title: storyListTitle(s), icon: s.icon, ids: s.ids, detail: s.detail, section: "Stories" });
