/* oxlint-disable eslint/no-console -- Test file. */
/* oxlint-disable eslint/no-magic-numbers -- Test file. */

import { type ExecException, exec, spawn } from 'node:child_process';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import process from 'node:process';

import * as clickHouse from '@clickhouse/client';

import { AppEnvironment } from '@node-c/core';

import * as dotenv from 'dotenv';
import Redis from 'ioredis';
import * as mysql from 'mysql2';

process.env.NODE_ENV = 'endToEndTests';

function getRedisNodeList(
  hosts: string,
  ports: string
): { host: string; port: number }[] {
  const hostList = hosts.split(',');
  const portList = ports.split(',');
  const nodeList: { host: string; port: number }[] = [];
  for (let i = 0; i < hostList.length; i++) {
    nodeList.push({
      host: hostList[i],
      port: Number.parseInt(portList[i] || portList[0], 10)
    });
  }
  return nodeList;
}

export async function teardown(): Promise<void> {
  let coursePlatformDelegatedMatches: RegExpMatchArray | null = null;
  try {
    const commandData = await new Promise<string>((resolve, reject) => {
      exec('netstat -tulpn | grep 2071', (err, data, stderr) => {
        let error: ExecException | string | null = err;
        if (
          !err &&
          stderr &&
          !stderr.includes('Not all processes could be identified')
        ) {
          error = stderr;
        }
        if (error) {
          console.error('[TestLog]: Teardown error at netstat:', error);
          reject();
          return;
        }
        resolve(data || '');
      });
    });
    coursePlatformDelegatedMatches = commandData.match(
      /:2071.+\s(\d+)\/_?node/
    );
  } catch (e) {
    console.info(e);
  }
  if (coursePlatformDelegatedMatches) {
    console.info('[TestLog]: Killing the server process at port 2071...');
    await new Promise<void>((resolve, reject) => {
      exec(
        `kill -INT ${coursePlatformDelegatedMatches[1]}`,
        (err, _data, stderr) => {
          const error = err || stderr;
          if (error) {
            console.error('[TestLog]: Teardown error at kill:', error);
            reject();
            return;
          }
          resolve();
        }
      );
    });
    console.info('[TestLog]: Server process at port 2071 killed successfully.');
  }
  // oxlint-disable-next-line no-use-before-define
  await teardownProcess(2061);
  // oxlint-disable-next-line no-use-before-define
  await teardownProcess(2051);
  let ssoServerMatches: RegExpMatchArray | null = null;
  try {
    const commandData = await new Promise<string>((resolve, reject) => {
      exec('netstat -tulpn | grep 2081', (err, data, stderr) => {
        let error: ExecException | string | null = err;
        if (
          !err &&
          stderr &&
          !stderr.includes('Not all processes could be identified')
        ) {
          error = stderr;
        }
        if (error) {
          console.error('[TestLog]: Teardown error at netstat:', error);
          reject();
          return;
        }
        resolve(data || '');
      });
    });
    ssoServerMatches = commandData.match(/:2081.+\s(\d+)\/_?node/);
  } catch (e) {
    console.info(e);
  }
  if (ssoServerMatches) {
    console.info('[TestLog]: Killing the server process at port 2081...');
    await new Promise<void>((resolve, reject) => {
      exec(`kill -INT ${ssoServerMatches[1]}`, (err, _data, stderr) => {
        const error = err || stderr;
        if (error) {
          console.error('[TestLog]: Teardown error at kill:', error);
          reject();
          return;
        }
        resolve();
      });
    });
    console.info('[TestLog]: Server process at port 2081 killed successfully.');
  }
  console.info('[TestLog]: Teardown completed.');
}

async function teardownProcess(port: number): Promise<void> {
  let serverProcessMatches: RegExpMatchArray | null = null;
  try {
    const commandData = await new Promise<string>((resolve, reject) => {
      exec(`netstat -tulpn | grep ${port}`, (err, data, stderr) => {
        let error: ExecException | string | null = err;
        if (
          !err &&
          stderr &&
          !stderr.includes('Not all processes could be identified')
        ) {
          error = stderr;
        }
        if (error) {
          console.error('[TestLog]: Teardown error at netstat:', error);
          reject();
          return;
        }
        resolve(data || '');
      });
    });
    serverProcessMatches = commandData.match(
      new RegExp(`/:${port}.+s(d+)/_?node/`)
    );
  } catch (e) {
    console.info(e);
  }
  if (serverProcessMatches) {
    console.info(`[TestLog]: Killing the server process at port ${port}...`);
    await new Promise<void>((resolve, reject) => {
      exec(`kill -INT ${serverProcessMatches[1]}`, (err, _data, stderr) => {
        const error = err || stderr;
        if (error) {
          console.error('[TestLog]: Teardown error at kill:', error);
          reject();
          return;
        }
        resolve();
      });
    });
    console.info('[TestLog]: Server process at port 2071 killed successfully.');
  }
}

export async function setup(): Promise<void> {
  // set the test server up and run the tests
  // parse the env vars
  const envVars = dotenv.parse(
    (
      await fs.readFile(
        path.resolve(
          import.meta.dirname,
          '../apps/test/envFiles/.endToEndTests.env'
        )
      )
    ).toString()
  );
  // TODO: generate ormconfig and datasource files
  // set up the main DB, empty it and seed the test data
  console.info('[TestLogs]: Setting up the main DB...');
  let connection = mysql.createConnection({
    host: envVars.DATA_DB_HOST,
    password: envVars.DATA_DB_PASSWORD,
    port: Number.parseInt(envVars.DATA_DB_PORT, 10),
    user: envVars.DATA_DB_USER
  });
  await new Promise<void>((resolve, reject) => {
    connection.connect((err) => {
      if (err) {
        reject(err);
        return;
      }
      resolve();
    });
  });
  await new Promise<void>((resolve, reject) => {
    connection.query(
      `drop database if exists ${envVars.DATA_DB_DATABASE_NAME};`,
      (err) => {
        if (err) {
          reject(err);
          return;
        }
        resolve();
      }
    );
  });
  await new Promise<void>((resolve, reject) => {
    connection.query(
      `create database ${envVars.DATA_DB_DATABASE_NAME};`,
      (err) => {
        if (err) {
          reject(err);
          return;
        }
        resolve();
      }
    );
  });
  await new Promise<void>((resolve, reject) => {
    exec(
      'cd apps/test && DATASOURCE_ENV=endToEndTests MODULE_NAMES=db npm run generate:datasource-files:local',
      (err, stdout, stderr) => {
        if (err) {
          reject(err);
          return;
        }
        if (stdout) {
          console.info(stdout);
        }
        if (stderr) {
          console.error(stderr);
        }
        resolve();
      }
    );
  });
  await new Promise<void>((resolve, reject) => {
    exec(
      'cd apps/test && DATASOURCE_ENV=endToEndTests npm run typeorm:migration:run:db',
      (err, stdout, stderr) => {
        if (err) {
          reject(err);
          return;
        }
        if (stdout) {
          console.info(stdout);
        }
        if (stderr) {
          console.error(stderr);
        }
        resolve();
      }
    );
  });
  await new Promise<void>((resolve, reject) => {
    connection.end((err) => {
      if (err) {
        reject(err);
        return;
      }
      resolve();
    });
  });
  console.info('[TestLogs]: Main DB set up. Setting up the configs DB...');
  // set up the configs DB, empty it and seed the test data
  connection = mysql.createConnection({
    host: envVars.DATA_DB_CONFIGS_HOST,
    password: envVars.DATA_DB_PASSWORD,
    port: Number.parseInt(envVars.DATA_DB_PORT, 10),
    user: envVars.DATA_DB_USER
  });
  await new Promise<void>((resolve, reject) => {
    connection.connect((err) => {
      if (err) {
        reject(err);
        return;
      }
      resolve();
    });
  });
  await new Promise<void>((resolve, reject) => {
    connection.query(
      `drop database if exists ${envVars.DATA_DB_CONFIGS_DATABASE_NAME};`,
      (err) => {
        if (err) {
          reject(err);
          return;
        }
        resolve();
      }
    );
  });
  await new Promise<void>((resolve, reject) => {
    connection.query(
      `create database ${envVars.DATA_DB_CONFIGS_DATABASE_NAME};`,
      (err) => {
        if (err) {
          reject(err);
          return;
        }
        resolve();
      }
    );
  });
  await new Promise<void>((resolve, reject) => {
    exec(
      'cd apps/test && DATASOURCE_ENV=endToEndTests MODULE_NAMES=dbConfigs npm run generate:datasource-files:local',
      (err, stdout, stderr) => {
        if (err) {
          reject(err);
          return;
        }
        if (stdout) {
          console.info(stdout);
        }
        if (stderr) {
          console.error(stderr);
        }
        resolve();
      }
    );
  });
  await new Promise<void>((resolve, reject) => {
    exec(
      'cd apps/test && DATASOURCE_ENV=endToEndTests npm run typeorm:migration:run:dbConfigs',
      (err, stdout, stderr) => {
        if (err) {
          reject(err);
          return;
        }
        if (stdout) {
          console.info(stdout);
        }
        if (stderr) {
          console.error(stderr);
        }
        resolve();
      }
    );
  });
  await new Promise<void>((resolve, reject) => {
    connection.end((err) => {
      if (err) {
        reject(err);
        return;
      }
      resolve();
    });
  });
  console.info('[TestLogs]: Configs DB set up. Setting up the auth mock DB...');
  await fs.rm(
    path.resolve(import.meta.dirname, '../apps/test/auth-mock.sqlite'),
    {
      force: true
    }
  );
  await new Promise<void>((resolve, reject) => {
    exec(
      'cd apps/test && DATASOURCE_ENV=endToEndTests MODULE_NAMES=authMock npm run generate:datasource-files:local',
      (err, stdout, stderr) => {
        if (err) {
          reject(err);
          return;
        }
        if (stdout) {
          console.info(stdout);
        }
        if (stderr) {
          console.error(stderr);
        }
        resolve();
      }
    );
  });
  await new Promise<void>((resolve, reject) => {
    exec(
      'cd apps/test && DATASOURCE_ENV=endToEndTests npm run typeorm:migration:run:authMock',
      (err, stdout, stderr) => {
        if (err) {
          reject(err);
          return;
        }
        if (stdout) {
          console.info(stdout);
        }
        if (stderr) {
          console.error(stderr);
        }
        resolve();
      }
    );
  });
  console.info('[TestLogs]: auth mock DB set up. Setting up the audit DB...');
  const clickHouseDBName = envVars.DATA_AUDIT_DATABASE_NAME;
  const clickHouseClient = clickHouse.createClient({
    // database: clickHouseDBName,
    password: envVars.DATA_AUDIT_PASSWORD,
    url: `http://${envVars.DATA_AUDIT_HOST}:${envVars.DATA_AUDIT_PORT}`,
    username: envVars.DATA_AUDIT_USER
  });
  await clickHouseClient.query({
    query: `drop database if exists ${clickHouseDBName}`
  });
  await clickHouseClient.query({
    query: `create database ${clickHouseDBName}`
  });
  await clickHouseClient.query({
    query:
      `create table ${clickHouseDBName}.userLoginLogs (` +
      'datetime datetime not null, ' +
      'userId bigint unsigned not null' +
      ') engine Log'
  });
  await clickHouseClient.query({
    query:
      `create table ${clickHouseDBName}.entityAuditLogs (` +
      'id UUID not null, ' +
      'action String not null, ' +
      'dataAfter JSON, ' +
      'dataBefore JSON, ' +
      'datetime DateTime not null, ' +
      'deletedAt Nullable(DateTime), ' +
      'entityName String not null, ' +
      'entityPrimaryKeyValue String not null, ' +
      'entityPrimaryKeysAdditionalData JSON, ' +
      'userId Nullable(UInt64)' +
      ') engine MergeTree order by datetime'
  });
  await clickHouseClient.close();
  console.info(
    '[TestLogs]: Audit DB set up. Cleaning up valkey from data from previous runs (slave client)...'
  );
  const slaveClient = new Redis({
    host: envVars.DATA_CACHE_AUTH_HOST,
    lazyConnect: true,
    password: envVars.DATA_CACHE_AUTH_PASSWORD,
    port: Number.parseInt(envVars.DATA_CACHE_AUTH_PORT!, 10)
  });
  await slaveClient.connect();
  await slaveClient.flushall();
  slaveClient.disconnect();
  console.info(
    '[TestLogs]: Cleaning up valkey from data from previous runs (main client)...'
  );
  const mainClient = new Redis({
    host: envVars.DATA_CACHE_HOST,
    lazyConnect: true,
    password: envVars.DATA_CACHE_PASSWORD,
    port: Number.parseInt(envVars.DATA_CACHE_PORT!, 10)
  });
  await mainClient.connect();
  await mainClient.flushall();
  mainClient.disconnect();
  console.info(
    '[TestLogs]: Cleaning up valkey from data from previous runs (cluster masters)...'
  );
  const clusterClient = new Redis.Cluster(
    getRedisNodeList(
      envVars.DATA_CACHE_CLUSTER_HOST,
      envVars.DATA_CACHE_CLUSTER_PORT
    ),
    {
      lazyConnect: true,
      redisOptions: { password: envVars.DATA_CACHE_CLUSTER_PASSWORD }
    }
  );
  await clusterClient.connect();
  const clusterFlushPromises: Promise<'OK'>[] = [];
  for (const clusterNode of clusterClient.nodes('master')) {
    clusterFlushPromises.push(clusterNode.flushall());
  }
  await Promise.all(clusterFlushPromises);
  clusterClient.disconnect();
  console.info(
    '[TestLogs]: Cleaning up valkey from data from previous runs (sentinel primary)...'
  );
  const sentinelClient = new Redis({
    lazyConnect: true,
    name: 'mymaster',
    password: envVars.DATA_CACHE_SENTINEL_PASSWORD,
    sentinelPassword: envVars.DATA_CACHE_SENTINEL_PASSWORD,
    sentinels: getRedisNodeList(
      envVars.DATA_CACHE_SENTINEL_HOST,
      envVars.DATA_CACHE_SENTINEL_PORT
    )
  });
  await sentinelClient.connect();
  await sentinelClient.flushall();
  sentinelClient.disconnect();
  console.info('[TestLogs]: Valkey cleaned up. Setting up logs...');
  const logsFilePath = path.resolve(
    import.meta.dirname,
    `../logs/app_logs_${process.env.NODE_ENV}.txt`
  );
  let appPromiseFulfilled = false;
  try {
    await fs.rm(logsFilePath);
  } catch {
    // console.info(e);
  }
  console.info('[TestLogs]: Logs set up. Starting apps...');
  await new Promise<void>((resolve, reject) => {
    const appsProcess = spawn('npm', ['run', 'start:apps-test:direct'], {
      env: {
        NODE_ENV: AppEnvironment.Test,
        NODE_V8_COVERAGE: path.resolve(
          import.meta.dirname,
          '../coverage/results-data'
        ),
        PATH: process.env.PATH
      }
    });
    appsProcess.on('exit', () => {
      if (appPromiseFulfilled) {
        return;
      }
      console.error('App exited unexpectedly.');
      appPromiseFulfilled = true;
      reject();
    });
    appsProcess.on('error', (data) => {
      if (appPromiseFulfilled) {
        return;
      }
      console.error('App process error:', data);
      appPromiseFulfilled = true;
      reject();
    });
    appsProcess.on('message', (data) => {
      const dataText = JSON.stringify(data);
      if (dataText.match(/Nest\sapplication\ssuccessfully\sstarted/)) {
        appPromiseFulfilled = true;
        resolve();
      }
    });
    appsProcess.stdout.on('data', (data) => {
      const dataText = data?.toString() || '';
      if (dataText.match(/Nest\sapplication\ssuccessfully\sstarted/)) {
        appPromiseFulfilled = true;
        resolve();
      }
    });
    appsProcess.stderr.on('data', (data) => {
      if (appPromiseFulfilled) {
        return;
      }
      const dataText: string = data?.toString() || '';
      if (dataText.indexOf('npm notice') !== -1) {
        console.info(dataText);
        return;
      }
      console.error('App stderr data:', dataText);
      appPromiseFulfilled = true;
      reject();
    });
    const appLogsInterval = setInterval(() => {
      (async (): Promise<void> => {
        try {
          const fileData = (await fs.readFile(logsFilePath)).toString();
          if (fileData.match(/Nest\sapplication\ssuccessfully\sstarted/)) {
            console.info('App started.');
            resolve();
            clearInterval(appLogsInterval);
          }
        } catch {
          // console.info(e);
        }
      })().then(
        () => true,
        (err) => {
          console.error(err);
          clearInterval(appLogsInterval);
          reject();
        }
      );
    }, 500);
  });
  console.info('[TestLogs]: Global setup completed.');
}
