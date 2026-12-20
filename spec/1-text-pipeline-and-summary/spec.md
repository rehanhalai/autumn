# Feature 1: Text Pipeline & Summary

## Goal
Turn raw pasted text into a concise, readable summary where every summary point links back to its exact source sentence—building trust and feeding downstream features.

## API Contract (`POST /api/process`)
- **Request:**
  ```json
  {
    "text": "Raw pasted article or chapter..."
  }
  ```
- **Response (Feature 1 fields of `processed_doc`):**
  ```json
  {
    "sentences": [
      { "id": 0, "text": "...", "score": 0.85 }
    ],
    "summary": [
      { "text": "...", "source_ids": [4, 5] }
    ]
  }
  ```

## Backend Pipeline & Why Each Step Exists
1. **Segmentation (`S0, S1, ...`):**
   - *What:* Clean whitespace and split raw text into indexed sentences.
   - *Why:* Gives every sentence a stable ID so summary links and flashcards can point back to exact source locations.
2. **Sentence Scoring (Centroid + TextRank + MMR):**
   - *What:* Vectorize sentences with `all-MiniLM-L6-v2`, score and rank them using Centroid and TextRank, then select diverse top sentences with MMR.
   - *Why:* Fast on CPU, avoids redundant sentences, keeps long texts within small local model token limits (~512 tokens), and identifies high-value sentences for Feature 2 (Cloze Cards).
3. **Summary Generation (`flan-t5-base`):**
   - *What:* Pass the text (or top-scored sentences) to the local `flan-t5-base` model.
   - *Why:* Turns disjointed key points into a smooth, fast-to-read overview.
4. **Source Linking:**
   - *What:* Embed each summary sentence with `all-MiniLM-L6-v2` and match it to the closest original sentence(s) via cosine similarity.
   - *Why:* Prevents blind trust in AI output—users can verify any claim in one click.

## Frontend (React)
- **Split-pane view:** Summary on the left with clickable `[S4]` source badges; original text on the right.
- Clicking a badge scrolls to and highlights the corresponding sentence in the original text.
