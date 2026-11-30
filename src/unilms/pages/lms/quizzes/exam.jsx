import { Navigate, useSearchParams } from 'react-router-dom';

/**
 * Legacy exam route.
 *
 * Online exams are taken in the CBT player, which loads the selected quiz from the
 * server WITHOUT answer keys and scores it on the server. This route only forwards
 * old links there. (It previously contained built-in sample questions with their
 * correct answers, which shipped to every student's browser.)
 */
const LmsQuizzesExam = () => {
  const [searchParams] = useSearchParams();
  const quizId = searchParams.get('quizId') || searchParams.get('id');

  if (quizId) {
    return <Navigate to={`/unilms/lms/assessments/cbt_player?quizId=${encodeURIComponent(quizId)}`} replace />;
  }
  return <Navigate to="/unilms/lms/quizzes" replace />;
};

export default LmsQuizzesExam;
