/** The API walkthrough, shared by the landing page, /docs and /api-keys. */
export function apiExamples(baseUrl: string) {
  const steps = {
    submit: `curl ${baseUrl}/api/v1/convert \\
  -H "Authorization: Bearer $FILEFORGE_KEY" \\
  -F "file=@report.pdf" \\
  -F "conversionType=pdf-word"

# 202  { "job_id": "2f9b1c…", "status": "queued" }`,
    poll: `curl ${baseUrl}/api/v1/jobs/$JOB_ID \\
  -H "Authorization: Bearer $FILEFORGE_KEY"

# 200  { "status": "completed", "conversion_id": "8a1c…", … }`,
    download: `curl ${baseUrl}/api/v1/conversions/$CONVERSION_ID/download \\
  -H "Authorization: Bearer $FILEFORGE_KEY" \\
  -o report.docx`,
  };
  return {
    ...steps,
    walkthrough: `# 1. Send the file\n${steps.submit}\n\n# 2. Check on the job\n${steps.poll}\n\n# 3. Download the result\n${steps.download}`,
  };
}

export function getAppUrl(): string {
  return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
}
