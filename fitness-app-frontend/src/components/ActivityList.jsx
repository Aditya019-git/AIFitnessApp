import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Divider,
  LinearProgress,
  MenuItem,
  Stack,
  TextField,
  Typography
} from '@mui/material';
import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { getActivities } from '../services/api';

const ACTIVITY_TYPES = ['ALL', 'RUNNING', 'WALKING', 'CYCLING'];

const GOALS_STORAGE_KEY = 'fitness_goals';

const loadGoals = () => {
  try {
    const raw = localStorage.getItem(GOALS_STORAGE_KEY);
    if (!raw) {
      return { weeklyMinutesGoal: 300, weeklyCaloriesGoal: 2000 };
    }
    const parsed = JSON.parse(raw);
    return {
      weeklyMinutesGoal: Number(parsed.weeklyMinutesGoal) || 300,
      weeklyCaloriesGoal: Number(parsed.weeklyCaloriesGoal) || 2000
    };
  } catch {
    return { weeklyMinutesGoal: 300, weeklyCaloriesGoal: 2000 };
  }
};

const asNumber = (value) => Number(value) || 0;

const getWeekStart = (dateValue) => {
  const date = new Date(dateValue);
  const day = (date.getDay() + 6) % 7;
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() - day);
  return date;
};

const toCsvValue = (value) => {
  const safe = String(value ?? '');
  return `"${safe.replace(/"/g, '""')}"`;
};

const ActivityList = ({ refreshTrigger }) => {
  const [activities, setActivities] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [selectedType, setSelectedType] = useState('ALL');
  const [sortBy, setSortBy] = useState('NEWEST');
  const [goals, setGoals] = useState(loadGoals);
  const navigate = useNavigate();

  const fetchActivities = async () => {
    setIsLoading(true);
    try {
      const response = await getActivities();
      setActivities(response.data || []);
    } catch (error) {
      console.error(error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchActivities();
  }, [refreshTrigger]);

  useEffect(() => {
    localStorage.setItem(GOALS_STORAGE_KEY, JSON.stringify(goals));
  }, [goals]);

  const filteredActivities = useMemo(() => {
    const normalizedSearch = searchText.trim().toLowerCase();

    const filtered = activities.filter((activity) => {
      const matchesType = selectedType === 'ALL' || activity.type === selectedType;
      const matchesSearch = !normalizedSearch
        || String(activity.type).toLowerCase().includes(normalizedSearch)
        || String(activity.duration).toLowerCase().includes(normalizedSearch)
        || String(activity.caloriesBurned).toLowerCase().includes(normalizedSearch);
      return matchesType && matchesSearch;
    });

    return filtered.sort((a, b) => {
      if (sortBy === 'OLDEST') {
        return new Date(a.createdAt) - new Date(b.createdAt);
      }
      if (sortBy === 'DURATION_DESC') {
        return asNumber(b.duration) - asNumber(a.duration);
      }
      if (sortBy === 'CALORIES_DESC') {
        return asNumber(b.caloriesBurned) - asNumber(a.caloriesBurned);
      }
      return new Date(b.createdAt) - new Date(a.createdAt);
    });
  }, [activities, searchText, selectedType, sortBy]);

  const totalDuration = useMemo(
    () => activities.reduce((sum, item) => sum + asNumber(item.duration), 0),
    [activities]
  );
  const totalCalories = useMemo(
    () => activities.reduce((sum, item) => sum + asNumber(item.caloriesBurned), 0),
    [activities]
  );
  const avgCaloriesPerMinute = totalDuration > 0
    ? (totalCalories / totalDuration).toFixed(2)
    : '0.00';

  const weeklyActivities = useMemo(() => {
    const startOfCurrentWeek = getWeekStart(new Date());
    return activities.filter((activity) => new Date(activity.createdAt) >= startOfCurrentWeek);
  }, [activities]);

  const weeklyMinutes = useMemo(
    () => weeklyActivities.reduce((sum, item) => sum + asNumber(item.duration), 0),
    [weeklyActivities]
  );
  const weeklyCalories = useMemo(
    () => weeklyActivities.reduce((sum, item) => sum + asNumber(item.caloriesBurned), 0),
    [weeklyActivities]
  );

  const weeklyMinutesProgress = Math.min(
    100,
    goals.weeklyMinutesGoal > 0 ? (weeklyMinutes / goals.weeklyMinutesGoal) * 100 : 0
  );
  const weeklyCaloriesProgress = Math.min(
    100,
    goals.weeklyCaloriesGoal > 0 ? (weeklyCalories / goals.weeklyCaloriesGoal) * 100 : 0
  );

  const weeklyTypeBreakdown = useMemo(() => {
    const map = {};
    weeklyActivities.forEach((activity) => {
      const key = activity.type || 'UNKNOWN';
      if (!map[key]) {
        map[key] = { count: 0, duration: 0, calories: 0 };
      }
      map[key].count += 1;
      map[key].duration += asNumber(activity.duration);
      map[key].calories += asNumber(activity.caloriesBurned);
    });
    return Object.entries(map);
  }, [weeklyActivities]);

  const handleGoalChange = (field, value) => {
    setGoals((prev) => ({
      ...prev,
      [field]: Math.max(1, asNumber(value))
    }));
  };

  const exportCsv = () => {
    const headers = ['id', 'type', 'duration_minutes', 'calories_burned', 'created_at'];
    const rows = filteredActivities.map((activity) => [
      activity.id,
      activity.type,
      activity.duration,
      activity.caloriesBurned,
      activity.createdAt
    ]);

    const csv = [
      headers.map(toCsvValue).join(','),
      ...rows.map((row) => row.map(toCsvValue).join(','))
    ].join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `activities_export_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <Stack spacing={2}>
      <Card>
        <CardContent>
          <Typography variant="h6" gutterBottom>Performance Dashboard</Typography>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={1}>
            <Chip label={`Total Activities: ${activities.length}`} color="primary" />
            <Chip label={`Total Duration: ${totalDuration} min`} color="success" />
            <Chip label={`Total Calories: ${totalCalories}`} color="warning" />
            <Chip label={`Avg Cal/Min: ${avgCaloriesPerMinute}`} color="secondary" />
          </Stack>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Typography variant="h6" gutterBottom>Weekly Goals</Typography>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ mb: 2 }}>
            <TextField
              label="Weekly Minutes Goal"
              type="number"
              size="small"
              value={goals.weeklyMinutesGoal}
              onChange={(e) => handleGoalChange('weeklyMinutesGoal', e.target.value)}
            />
            <TextField
              label="Weekly Calories Goal"
              type="number"
              size="small"
              value={goals.weeklyCaloriesGoal}
              onChange={(e) => handleGoalChange('weeklyCaloriesGoal', e.target.value)}
            />
          </Stack>
          <Typography variant="body2">
            Minutes Progress: {weeklyMinutes} / {goals.weeklyMinutesGoal}
          </Typography>
          <LinearProgress
            variant="determinate"
            value={weeklyMinutesProgress}
            sx={{ mb: 2, mt: 0.5, height: 8, borderRadius: 2 }}
          />
          <Typography variant="body2">
            Calories Progress: {weeklyCalories} / {goals.weeklyCaloriesGoal}
          </Typography>
          <LinearProgress
            variant="determinate"
            value={weeklyCaloriesProgress}
            sx={{ mt: 0.5, height: 8, borderRadius: 2 }}
          />
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Typography variant="h6" gutterBottom>Smart Filters and Actions</Typography>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
            <TextField
              label="Search (type, duration, calories)"
              size="small"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              sx={{ minWidth: 240 }}
            />
            <TextField
              select
              label="Type"
              size="small"
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              sx={{ minWidth: 160 }}
            >
              {ACTIVITY_TYPES.map((type) => (
                <MenuItem key={type} value={type}>{type}</MenuItem>
              ))}
            </TextField>
            <TextField
              select
              label="Sort By"
              size="small"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              sx={{ minWidth: 200 }}
            >
              <MenuItem value="NEWEST">Newest First</MenuItem>
              <MenuItem value="OLDEST">Oldest First</MenuItem>
              <MenuItem value="DURATION_DESC">Duration (High to Low)</MenuItem>
              <MenuItem value="CALORIES_DESC">Calories (High to Low)</MenuItem>
            </TextField>
            <Button variant="outlined" onClick={fetchActivities}>Refresh</Button>
            <Button variant="contained" onClick={exportCsv}>Export CSV</Button>
          </Stack>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Typography variant="h6" gutterBottom>Weekly Type Breakdown</Typography>
          {weeklyTypeBreakdown.length === 0 && (
            <Typography variant="body2">No activities logged in the current week.</Typography>
          )}
          {weeklyTypeBreakdown.map(([type, stats]) => (
            <Box key={type} sx={{ mb: 1 }}>
              <Typography variant="body2">
                {type}: {stats.count} sessions, {stats.duration} min, {stats.calories} calories
              </Typography>
              <Divider sx={{ mt: 0.5 }} />
            </Box>
          ))}
        </CardContent>
      </Card>

      <Typography variant="h6">
        Activities ({filteredActivities.length})
      </Typography>

      {isLoading && <Typography>Loading activities...</Typography>}

      {!isLoading && filteredActivities.length === 0 && (
        <Typography>No activities found for current filters.</Typography>
      )}

      <Stack spacing={2}>
        {filteredActivities.map((activity) => (
          <Card
            key={activity.id}
            sx={{ cursor: 'pointer' }}
            onClick={() => navigate(`/activities/${activity.id}`)}
          >
            <CardContent>
              <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between">
                <Box>
                  <Typography variant="h6">{activity.type}</Typography>
                  <Typography>Duration: {activity.duration} minutes</Typography>
                  <Typography>Calories: {activity.caloriesBurned}</Typography>
                </Box>
                <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                  {new Date(activity.createdAt).toLocaleString()}
                </Typography>
              </Stack>
            </CardContent>
          </Card>
        ))}
      </Stack>
    </Stack>
  );
};

export default ActivityList;
