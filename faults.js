import express from 'express';
import sqlite3 from 'sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();

// Database setup
const dbPath = path.join(__dirname, 'database.sqlite');
const db = new sqlite3.Database(dbPath);

// GET /api/faults - Fetch faults from GenieACS
router.get('/', async (req, res) => {
  try {
    // Get GenieACS URL from database using same pattern as other endpoints
    db.all('SELECT key, value FROM settings WHERE key = ?', ['genieAcsUrl'], async (err, settings) => {
      if (err) {
        console.error('Database error:', err);
        return res.status(500).json({
          error: 'Database error',
          detail: err.message
        });
      }

      // Convert settings array to object
      const config = {};
      settings.forEach(row => {
        config[row.key] = row.value;
      });

      // Check if GenieACS URL is configured
      if (!config.genieAcsUrl) {
        return res.status(500).json({
          error: 'GenieACS URL not configured',
          detail: 'Please configure GenieACS URL in settings first'
        });
      }

      const baseUrl = config.genieAcsUrl;

      try {
        const faultsBaseUrl = baseUrl.replace('/devices', '/faults');
        const faultsApiUrl = `${faultsBaseUrl}?projection=${encodeURIComponent('_id,device,channel,timestamp,code,message,retries,provisions')}`;

        const faultsResponse = await fetch(faultsApiUrl, {
          method: 'GET',
          headers: {
            'Accept': 'application/json',
            'Accept-Encoding': 'gzip'
          }
        });

        if (!faultsResponse.ok) {
          throw new Error(`GenieACS API error: ${faultsResponse.status} ${faultsResponse.statusText}`);
        }

        const faultsData = await faultsResponse.json();

        // Sort newest first
        const sorted = Array.isArray(faultsData)
          ? faultsData.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
          : [];

        res.json({
          success: true,
          data: sorted,
          total: sorted.length
        });

      } catch (apiError) {
        console.error('GenieACS API error:', apiError);
        res.status(500).json({
          error: 'Failed to fetch faults from GenieACS',
          detail: apiError.message
        });
      }
    });

  } catch (error) {
    console.error('Faults endpoint error:', error);
    res.status(500).json({
      error: 'Internal server error',
      detail: error.message
    });
  }
});

// DELETE /api/faults/:faultId - Delete a specific fault
router.delete('/:faultId', async (req, res) => {
  try {
    const { faultId } = req.params;

    if (!faultId) {
      return res.status(400).json({
        error: 'Fault ID is required',
        message: 'Please provide a valid fault ID'
      });
    }

    // Get GenieACS URL from database using same pattern as other endpoints
    db.all('SELECT key, value FROM settings WHERE key = ?', ['genieAcsUrl'], async (err, settings) => {
      if (err) {
        console.error('Database error:', err);
        return res.status(500).json({
          error: 'Database error',
          detail: err.message
        });
      }

      // Convert settings array to object
      const config = {};
      settings.forEach(row => {
        config[row.key] = row.value;
      });

      // Check if GenieACS URL is configured
      if (!config.genieAcsUrl) {
        return res.status(500).json({
          error: 'GenieACS URL not configured',
          detail: 'Please configure GenieACS URL in settings first'
        });
      }

      const baseUrl = config.genieAcsUrl;

      try {
        const faultsBaseUrl = baseUrl.replace('/devices', '/faults');
        const deleteUrl = `${faultsBaseUrl}/${encodeURIComponent(faultId)}`;

        const deleteResponse = await fetch(deleteUrl, {
          method: 'DELETE',
          headers: {
            'Accept': 'application/json',
            'Content-Type': 'application/json'
          }
        });

        if (deleteResponse.ok) {
          res.json({
            success: true,
            message: 'Fault deleted successfully',
            faultId: faultId
          });
        } else {
          const errorText = await deleteResponse.text();
          res.status(deleteResponse.status).json({
            error: 'Failed to delete fault',
            detail: `GenieACS API returned ${deleteResponse.status}: ${errorText}`,
            faultId: faultId
          });
        }

      } catch (apiError) {
        console.error('GenieACS API error:', apiError);
        res.status(500).json({
          error: 'Failed to delete fault from GenieACS',
          detail: apiError.message,
          faultId: faultId
        });
      }
    });

  } catch (error) {
    console.error('Delete fault endpoint error:', error);
    res.status(500).json({
      error: 'Internal server error',
      detail: error.message
    });
  }
});

export default router;