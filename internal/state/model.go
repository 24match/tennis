package state

import (
	"tennis-journal/internal/model"
)

type State struct {
	Version    int                `json:"version"`
	Demo       bool               `json:"demo"`
	Me         *model.User        `json:"me"`
	Families   []model.Family     `json:"families"`
	Summary    model.Summary      `json:"summary"`
	Hours      model.HoursSummary `json:"hours"`
	Skills     []model.Skill      `json:"skills"`
	Lessons    []model.Lesson     `json:"lessons"`
	Bookings   []model.Booking    `json:"bookings"`
	Rackets    []model.Racket     `json:"rackets"`
	CoachHours []model.CoachHour  `json:"coachHours"`
}

func (s *State) ensureSlices() {
	if s.Skills == nil {
		s.Skills = []model.Skill{}
	}
	if s.Lessons == nil {
		s.Lessons = []model.Lesson{}
	}
	if s.Bookings == nil {
		s.Bookings = []model.Booking{}
	}
	if s.Rackets == nil {
		s.Rackets = []model.Racket{}
	}
	if s.Families == nil {
		s.Families = []model.Family{}
	}
	if s.CoachHours == nil {
		s.CoachHours = []model.CoachHour{}
	}
	for i := range s.Lessons {
		if s.Lessons[i].Skills == nil {
			s.Lessons[i].Skills = []model.LessonSkill{}
		}
	}
}
