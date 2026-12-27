import styles from "./FeedbackCard.module.css";

interface FeedbackCardProps {
  praise: string;
  tips: string[];
  htmlLang: string;
}

export function FeedbackCard({ praise, tips, htmlLang }: FeedbackCardProps) {
  const limitedTips = tips.slice(0, 2);
  if (!praise && limitedTips.length === 0) return null;

  return (
    <div className={styles.card}>
      {praise && (
        <div className={styles.section}>
          <h3 className={styles.heading}>What worked</h3>
          <p lang={htmlLang} className={styles.praise}>
            {praise}
          </p>
        </div>
      )}

      {limitedTips.length > 0 && (
        <div className={`${styles.section} ${praise ? styles.divider : ""}`.trim()}>
          <h3 className={styles.heading}>Next take tips</h3>
          <ol className={styles.tipsList}>
            {limitedTips.map((tip, index) => (
              <li key={tip} lang={htmlLang} className={styles.tipItem}>
                <span aria-hidden="true" className={styles.tipNumber}>
                  {index + 1}
                </span>
                <span>{tip}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
