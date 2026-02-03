
# Run and deploy your AI  app

This contains everything you need to run your app locally.

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set your OpenRouter API key in [.env.local](.env.local) as `OPENROUTER_API_KEY` (or `API_KEY`), e.g.:

   ```env
   OPENROUTER_API_KEY=your_openrouter_api_key_here
   ```

3. Run the app:
   `npm run dev`

Note: This project now uses OpenRouter for model calls. If you prefer another provider, set the `API_KEY` env var to that provider's key and adapt the client code.
