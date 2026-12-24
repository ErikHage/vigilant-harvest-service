function getEnvVar(key: string): string {
  return process.env[key] || '';
}

/** Whether to log what a user typed. An unset or misspelt value is not dev. */
function isDev(): boolean {
  return process.env.DEPLOYMENT_ENVIRONMENT === 'dev';
}

export default {
  getEnvVar,
  isDev,
}
