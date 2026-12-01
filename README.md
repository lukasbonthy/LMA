# Lukas’s Mindset Academy

LMA brings together video courses on wealth, God, and mindset. A single Node.js service serves the courses, the 3D scenes, and the Wisdom feed.

## Deploy on Render

[Deploy Lukas’s Mindset Academy on Render](https://render.com/deploy?repo=https://github.com/lukasbonthy/LMA)

Select `main`, review the free web service, and click **Deploy Blueprint**. When the service is live, open its `onrender.com` address. The build and start commands are set in [render.yaml](render.yaml).

### Keep Wisdom likes and views between deploys

The free service stores feed activity in a local SQLite database. Counters reset when Render spins down, restarts, or redeploys the service. Course progress stays in each learner’s browser.

For durable counters, choose a paid web service plan in `render.yaml` and add these fields to that service before deploying. Render bills for the service and its disk. [Persistent disk documentation](https://render.com/docs/disks)

```yaml
    disk:
      name: wisdom-activity
      mountPath: /var/data
      sizeGB: 1
    envVars:
      - key: DATA_DIR
        value: /var/data
```

## Run locally

With Node.js 24 installed, run these commands from the repository root.

```sh
npm run build
npm start
```

Use `PORT` to select a listening port and `DATA_DIR` to change the database directory. The default database directory is `.data`.
