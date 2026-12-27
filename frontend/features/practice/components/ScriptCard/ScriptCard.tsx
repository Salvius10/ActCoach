import { Text } from "@/components/ui";
import { getLanguageOption } from "@/constants";
import type { Scene } from "@/types";
import styles from "./ScriptCard.module.css";

export type ScriptFocus = "partner" | "user" | null;

interface ScriptCardProps {
  scene: Scene;
  focus?: ScriptFocus;
}

export function ScriptCard({ scene, focus = null }: ScriptCardProps) {
  const htmlLang = getLanguageOption(scene.language).htmlLang;
  const partnerActive = focus === "partner";
  const userRecording = focus === "user";

  return (
    <article className={styles.card}>
      {scene.setup && (
        <div className={styles.setupRow}>
          <Text variant="muted" lang={htmlLang}>
            {scene.setup}
          </Text>
        </div>
      )}

      {scene.partner_line && (
        <div className={`${styles.partnerRow} ${partnerActive ? styles.partnerActive : ""}`.trim()}>
          <span aria-hidden="true" className={styles.avatar}>
            A
          </span>
          <div className={styles.partnerText}>
            <span
              className={`${styles.rowLabel} ${partnerActive ? styles.rowLabelActive : ""}`.trim()}
            >
              Partner says
            </span>
            <p lang={htmlLang} className={styles.partnerLine}>
              “{scene.partner_line}”
            </p>
          </div>
        </div>
      )}

      <div className={`${styles.userRow} ${userRecording ? styles.userRecording : ""}`.trim()}>
        <span
          aria-hidden="true"
          className={`${styles.accentBar} ${userRecording ? styles.accentBarRecording : ""}`.trim()}
        />
        <div className={styles.userText}>
          <span
            className={`${styles.rowLabel} ${userRecording ? styles.rowLabelRecording : styles.rowLabelActive}`.trim()}
          >
            {userRecording && <span aria-hidden="true" className={styles.liveDot} />}
            Your line{scene.character ? ` · ${scene.character}` : ""}
          </span>
          <p lang={htmlLang} className={styles.userLine}>
            {scene.dialogue}
          </p>
        </div>
      </div>
    </article>
  );
}
