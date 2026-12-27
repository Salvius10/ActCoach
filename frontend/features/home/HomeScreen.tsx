"use client";

import { APP_COPY } from "@/constants";
import { Heading, Text } from "@/components/ui";
import { MoodQuickCards } from "./components/MoodQuickCards";
import { ScenePromptBar } from "./components/ScenePromptBar";
import { useHomeScreen } from "./useHomeScreen";
import styles from "./HomeScreen.module.css";

interface HomeScreenProps {
  loading?: boolean;
  onStartScene: (mood?: string) => void;
}

export function HomeScreen({ loading = false, onStartScene }: HomeScreenProps) {
  const { prompt, setPrompt, submitPrompt, selectMood } = useHomeScreen({ onStartScene });

  return (
    <section aria-labelledby="home-title" className={styles.screen}>
      <div className={styles.hero}>
        <Heading id="home-title" as="h1" size="hero" align="center" autoFocus>
          {APP_COPY.homeTitleLineOne}
          <br />
          {APP_COPY.homeTitleLineTwo}
        </Heading>
        <Text variant="lead" align="center" className={styles.subtitle}>
          {APP_COPY.homeSubtitle}
        </Text>
      </div>

      <div className={styles.actions}>
        <ScenePromptBar
          value={prompt}
          loading={loading}
          onChange={setPrompt}
          onSubmit={submitPrompt}
        />
        <MoodQuickCards disabled={loading} onSelect={selectMood} />
      </div>

      <Text variant="caption" family="serif" align="center" className={styles.footnote}>
        {APP_COPY.homeFootnote}
      </Text>
    </section>
  );
}
