export const VALID_PRIORITIES = ["high", "medium", "low"];

export function validateTaskInput(input) {
  const title = typeof input?.title === "string" ? input.title.trim() : "";
  const description =
    typeof input?.description === "string" ? input.description.trim() : "";
  const priority = VALID_PRIORITIES.includes(input?.priority)
    ? input.priority
    : "medium";
  const dueDate =
    typeof input?.dueDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input.dueDate.trim())
      ? input.dueDate.trim()
      : null;

  if (!title) {
    return { valid: false, error: "Task title is required." };
  }
  if (title.length > 300) {
    return { valid: false, error: "Task title must be 300 characters or fewer." };
  }
  if (description.length > 5000) {
    return {
      valid: false,
      error: "Description must be 5000 characters or fewer.",
    };
  }

  const rawSubtasks = Array.isArray(input?.subtasks) ? input.subtasks : [];
  const subtasks = rawSubtasks
    .map((item, idx) => ({
      id: typeof item?.id === "string" && item.id ? item.id : `sub-${Date.now()}-${idx}`,
      title: typeof item?.title === "string" ? item.title.trim() : "",
      completed: Boolean(item?.completed),
    }))
    .filter((item) => item.title.length > 0)
    .slice(0, 100);

  return {
    valid: true,
    data: {
      title,
      description,
      categoryId: input?.categoryId || null,
      subjectId: input?.subjectId || null,
      priority,
      dueDate,
      subtasks,
    },
  };
}

export function validateNamedEntity(name, label = "Name") {
  const trimmed = typeof name === "string" ? name.trim() : "";
  if (!trimmed) {
    return { valid: false, error: `${label} is required.` };
  }
  if (trimmed.length > 80) {
    return { valid: false, error: `${label} must be 80 characters or fewer.` };
  }
  return { valid: true, name: trimmed };
}

export function validateStudyGoalInput(input) {
  const title = typeof input?.title === "string" ? input.title.trim() : "";
  const targetCount = Number(input?.targetCount);

  if (!title) {
    return { valid: false, error: "Study goal title is required." };
  }
  if (title.length > 200) {
    return { valid: false, error: "Study goal title must be 200 characters or fewer." };
  }
  if (!Number.isFinite(targetCount) || targetCount < 1 || targetCount > 100) {
    return { valid: false, error: "Target tasks must be between 1 and 100." };
  }

  return {
    valid: true,
    data: {
      title,
      targetCount: Math.round(targetCount),
      subjectId: input?.subjectId || null,
      dateKey: input?.dateKey,
    },
  };
}
