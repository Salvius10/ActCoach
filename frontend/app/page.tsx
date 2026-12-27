"use client";

import { BackgroundWash, Header, PageContainer } from "@/components/layout";
import {
  Alert,
  ArrowLeftIcon,
  Button,
  Heading,
  MicIcon,
  Text,
  WaveLoader,
} from "@/components/ui";
import { APP_COPY } from "@/constants";
import { HomeScreen, LanguageDropdown } from "@/features/home";
import { MicCheckScreen } from "@/features/mic-check";
import { PracticeScreen } from "@/features/practice";
import { ResultsScreen } from "@/features/results";
import { useSessionFlow } from "@/hooks";
import styles from "./page.module.css";

export default function Page() {
  const session = useSessionFlow();
  const isHome = session.phase === "home";
  const isBusy = session.phase === "analysing" || session.sceneLoading;
  const sceneGone =
    session.error?.context === "take" &&
    (session.error.code === "SCENE_EXPIRED" || session.error.code === "LANGUAGE_MISMATCH");

  return (
    <div className={styles.shell}>
      <BackgroundWash />

      <Header onBrandClick={session.goHome}>
        {isHome ? (
          <div className={styles.headerActions}>
            <LanguageDropdown value={session.language} onChange={session.selectLanguage} />
            <Button variant="secondary" size="sm" pill onClick={session.openMicCheck}>
              <MicIcon className="h-3.5 w-3.5" />
              {session.savedBaseline ? APP_COPY.micCheckReady : APP_COPY.micCheckNeeded}
            </Button>
          </div>
        ) : (
          <div className={styles.headerActions}>
            <Button variant="secondary" size="sm" pill onClick={session.goHome}>
              <ArrowLeftIcon className="h-3.5 w-3.5" />
              {APP_COPY.backHome}
            </Button>
          </div>
        )}
      </Header>

      <PageContainer>
        {session.warnings.length > 0 && (
          <div className={styles.bannerRow}>
            <Alert
              tone="warning"
              messages={session.warnings}
              onDismiss={session.dismissWarnings}
              dismissLabel={APP_COPY.dismiss}
            />
          </div>
        )}

        {isHome && (
          <HomeScreen loading={session.sceneLoading} onStartScene={session.startFromHome} />
        )}

        {session.phase === "mic-check" && (
          <MicCheckScreen
            key={session.language}
            language={session.language}
            notice={session.micNotice}
            onDone={session.handleMicCheckDone}
            onWarning={session.addWarning}
          />
        )}

        {session.phase === "scene" && session.sceneLoading && (
          <section role="status" className={styles.statusCard}>
            <WaveLoader />
            <Heading as="h1" size="title" align="center" autoFocus>
              {APP_COPY.sceneLoadingTitle}
            </Heading>
            <Text variant="lead" align="center">
              {APP_COPY.sceneLoadingSubtitle}
            </Text>
          </section>
        )}

        {session.phase === "analysing" && (
          <section role="status" className={styles.statusCard}>
            <WaveLoader />
            <Heading as="h1" size="title" align="center" autoFocus>
              {APP_COPY.analysingTitle}
            </Heading>
            <Text variant="lead" align="center">
              {APP_COPY.analysingSubtitle}
            </Text>
          </section>
        )}

        {session.phase === "scene" && !session.sceneLoading && (
          <>
            {session.error && (
              <div className={styles.bannerRow}>
                <Alert tone="error">
                  <Text variant="body">{session.error.message}</Text>
                  <div className={styles.statusActions}>
                    {sceneGone && (
                      <Button size="sm" onClick={session.goHome}>
                        {APP_COPY.newScene}
                      </Button>
                    )}
                    {!sceneGone && session.error.context === "take" && session.error.resendable && (
                      <Button size="sm" onClick={session.resendTake}>
                        {APP_COPY.tryAgain}
                      </Button>
                    )}
                    {session.error.context === "scene" && (
                      <Button size="sm" onClick={session.retryScene}>
                        {APP_COPY.tryAgain}
                      </Button>
                    )}
                  </div>
                </Alert>
              </div>
            )}

            {session.scene && session.savedBaseline && (
              <PracticeScreen
                key={`${session.scene.scene_id}:${session.attempt}`}
                scene={session.scene}
                savedBaseline={session.savedBaseline}
                takeNumber={session.takeNumber}
                readOnly={sceneGone}
                onTake={(take) => void session.submitRecording(take)}
                onMicChanged={session.handleMicChanged}
                onSceneExpired={session.handleSceneExpired}
                onWarning={session.addWarning}
              />
            )}
          </>
        )}

        {session.phase === "results" && session.result && (
          <ResultsScreen
            result={session.result}
            previousResult={session.previousResult}
            takeUrl={session.takeUrl}
            language={session.language}
            takeNumber={session.takeNumber}
            onRetry={session.retrySameScene}
            onNewScene={session.goHome}
          />
        )}

        {(session.phase === "scene" || session.phase === "results") && !isBusy && (
          <div className={styles.footerLinks}>
            <Button variant="ghost" size="sm" onClick={session.goHome}>
              {APP_COPY.newScene}
            </Button>
            <Button variant="ghost" size="sm" onClick={session.openMicCheck}>
              {APP_COPY.redoMicCheck}
            </Button>
          </div>
        )}
      </PageContainer>
    </div>
  );
}
